import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'

let store: Awaited<ReturnType<typeof openBakeryFixture>>
let now: Date
const conflict = { statusCode: 409 }
const move = (quantity: number) => ({ operationId: randomUUID(), quantity })

beforeEach(async () => {
  now = new Date('2026-12-15T15:00:00Z')
  store = await openBakeryFixture(undefined, () => now)
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
  await store.batches.save({
    ...move(4), productId: 'bread', menuRevision: 0, recipeRevision: 1, manufactured: '2026-12-15', days: 7,
  })
  await store.batches.complete(1, 4)
  await store.batches.dispatch(1, move(2))
  await store.batches.receive(1, move(2))
}, 30_000)

afterEach(async () => { await store.close() })

async function draft(bakery: number, outlet: number) {
  const { preview: { cash, day, version } } = await store.closing.view(false)
  return { id: randomUUID(), cash, day, version, counts: { 1: { bakery, outlet } } }
}

const found = (number: number, foundQuantity: number) => ({
  number, foundQuantity, operationId: randomUUID(), decision: 'found' as const, reason: 'Located at packing station',
})

async function verifyPartialRecovery() {
  await expect(store.shortages.decide(found(1, 3), 'owner')).rejects.toMatchObject({ statusCode: 400 })
  const partial = found(1, 1)
  await expect(store.shortages.decide({ ...partial, foundQuantity: undefined }, 'owner')).rejects.toMatchObject({ statusCode: 400 })
  const decide = () => store.shortages.decide(partial, 'owner')
  const [saved, retry] = await Promise.all([decide(), decide()])
  expect(retry).toEqual(saved)
  await expect(store.shortages.decide({ ...partial, foundQuantity: 2 }, 'owner')).rejects.toMatchObject(conflict)
}

for (const location of ['bakery', 'outlet'] as const) {
  test(location + ' waste must be accounted for before resolving an overlapping shortage', async () => {
    const damage = { ...move(1), photo: 'evidence', reason: 'Torn bag' }
    await store.waste.report(1, location, damage, 'cashier')
    const input = location === 'outlet' ? await draft(2, 0) : await draft(0, 2)
    await store.closing.submit(input, 'cashier')
    const approve = () => store.waste.decide(1, damage.operationId, 'approved', 'owner')
    await expect(approve()).rejects.toMatchObject(conflict)
    await verifyPartialRecovery()
    expect(await store.shortages.list()).toMatchObject([
      { number: 2, fromShortage: 1, quantity: 1, status: 'pending', location },
      { number: 1, foundQuantity: 1, quantity: 2, status: 'found', location },
    ])
    expect((await store.stock.read()).bread[location]).toBe(0)
    await approve()
    await store.shortages.decide({ number: 2, operationId: randomUUID(), decision: 'missing', reason: 'Recounted' }, 'owner')
    expect((await store.stock.read()).bread[location]).toBe(0)
    now = new Date('2026-12-16T15:00:00Z')
    const { preview } = await store.closing.view(false)
    expect(preview.stock[0]).toMatchObject({ waste: 1, [location]: 0, shortages: { [location]: { missing: 1, pending: 0 } } })
  })
}

test('a larger gap holds only the increase and an owner decision invalidates a stale count', async () => {
  await store.closing.submit(await draft(2, 1), 'cashier')
  now = new Date('2026-12-16T15:00:00Z')
  await store.closing.submit(await draft(2, 0), 'cashier')
  expect(await store.shortages.list()).toMatchObject([{ quantity: 1 }, { quantity: 1 }])
  expect((await store.stock.read()).bread.outlet).toBe(0)
  now = new Date('2026-12-17T15:00:00Z')
  const stale = await draft(2, 0)
  await store.shortages.decide(found(1, 1), 'owner')
  await expect(store.closing.submit(stale, 'cashier')).rejects.toMatchObject(conflict)
  await store.closing.submit(await draft(2, 2), 'cashier')
  expect((await store.stock.read()).bread.outlet).toBe(1)
  expect(await store.shortages.list()).toMatchObject([{ status: 'pending' }, { status: 'found' }])
})
