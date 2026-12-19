import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { askAssistant } from '../assistant'
import { defaultSettings } from '../../shared/settings'
import { openBakeryFixture } from '../../tests/bakery-store'

test('close reconciles 10 produced, 5 sold, 3 in bakery and 2 at outlet', async () => {
  let now = new Date('2026-12-13T20:00:00Z') // 01:30 IST the following date
  const store = await openBakeryFixture(undefined, () => now)
  try {
    await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
    const { number } = await store.batches.save({
      productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
      quantity: 10, days: 7, manufactured: '2026-12-14',
    })
    await store.batches.complete(number, 10)
    await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 7 })
    await store.batches.receive(number, { operationId: randomUUID(), quantity: 7 })
    const operationId = randomUUID()
    const items = [{ productId: 'bread', quantity: 5 }]
    await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
    const sale = await store.checkout({ operationId, service: 'Dine in', items })
    const { preview } = await store.closing.view(false)
    expect(preview).toMatchObject({
      day: '2026-12-13', cash: sale.total, orders: 1,
      stock: [{ batch: number, produced: 10, sold: 5, bakery: 3, outlet: 2, transit: 0, waste: 0 }],
    })
    expect(await store.today()).toMatchObject({ day: preview.day, count: 1, total: sale.total })
    const wasteId = randomUUID()
    await store.waste.report(number, 'outlet', { operationId: wasteId, quantity: 1, reason: 'Damaged', photo: 'test evidence' }, 'counter')
    expect((await store.closing.view(false)).preview.stock[0]).toMatchObject({ outlet: 2, pendingWaste: 1 })
    await store.waste.decide(number, wasteId, 'approved', 'owner')
    const revised = (await store.closing.view(false)).preview
    expect(revised.stock[0]).toMatchObject({ bakery: 3, outlet: 1, waste: 1, pendingWaste: 0 })
    const input = { id: randomUUID(), day: revised.day, version: revised.version, cash: sale.total - 50, counts: { [number]: { bakery: 3, outlet: 0 } } }
    await expect(store.closing.submit({ ...input, counts: {} }, 'counter')).rejects.toMatchObject({ statusCode: 400 })
    await expect(store.closing.submit(input, 'owner')).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.closing.submit(input, 'local-demo')).rejects.toMatchObject({ statusCode: 409 })
    await expect(store.closing.submit({ ...input, version: preview.version }, 'counter')).rejects.toMatchObject({ statusCode: 409 })
    const [record, repeat] = await Promise.all([store.closing.submit(input, 'counter'), store.closing.submit(input, 'counter')])
    expect(repeat).toEqual(record)
    await expect(store.closing.sign(input.day, 'counter', input.id)).rejects.toMatchObject({ statusCode: 403 })
    const signed = await store.closing.sign(input.day, 'owner', input.id)
    expect(signed.signature?.by).toBe('owner')
    now = new Date('2026-12-13T20:30:00Z')
    expect(await store.today()).toMatchObject({ day: '2026-12-14', count: 0 })
    expect((await store.closing.view(true)).record).toEqual(signed)
    expect(await store.closing.sign(input.day, 'owner', input.id)).toEqual(signed)
    expect(await store.closing.saved(input.day)).toEqual(signed)
  } finally { await store.close() }
}, 30000)

test('the night close prompt opens the same workspace without performing a write', async () => {
  const unexpected = async () => { throw new Error('No operation should run') }
  await expect(askAssistant('Sign the night close', unexpected, defaultSettings.ai)).resolves.toEqual({ task: 'closing' })
})
