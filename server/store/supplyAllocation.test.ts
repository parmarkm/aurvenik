import { approveRecipe } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { prepareSites } from '../../tests/sites-fixture'
import { openStore } from './index'

const actor = { username: 'fixture-owner', role: 'admin' } as const
const date = '2026-12-20'
const beans = 'ING-1001'
const milk = 'ING-0312'

async function setup() {
  const store = await openStore(undefined, () => new Date(date + 'T10:00:00Z'), true)
  onTestFinished(() => store.close())
  const { company, bakery, cafe } = await prepareSites(store)
  await store.directory.setup({ operationId: randomUUID(), username: actor.username, password: randomUUID() })
  await store.workforce.save({
    id: randomUUID(), revision: 0, directoryRevision: 1, companyId: company.id,
    change: { kind: 'mapping', mapping: { bakeryId: bakery.id, outletId: cafe.id } },
  }, actor.username)
  const lots = async () => (await store.supply.read(actor)).lots
  const send = (siteId: string, revision: number, code: string, accepted: number) => store.supply.save({
    siteId, revision, operationId: randomUUID(),
    change: { action: 'delivery', code, supplier: 'Sample', date, reference: randomUUID(), lot: 'A', accepted, damaged: 0 },
  }, actor)
  const items = [{ productId: 'coffee', quantity: 1 }]
  const sale = { operationId: randomUUID(), items, service: 'Takeaway' as const }
  await store.stock.reserve({ orderId: sale.operationId, command: randomUUID(), items })
  await approveRecipe(store, 'coffee')
  let reviewRef: string | undefined
  async function pay() {
    reviewRef ??= (await store.reviewSaleReadiness(sale, actor.username)).reviewRef
    return store.checkout({ ...sale, reviewRef }, actor.username)
  }
  return { store, lots, send, bakery: bakery.id, cafe: cafe.id, pay }
}

test('PUR-05 a paid café recipe cannot borrow bakery stock, even with one milligram missing', async () => {
  const { store, lots, send, bakery, cafe, pay } = await setup()
  await send(bakery, 0, beans, 20_000)
  await send(cafe, 0, milk, 120_000)
  await send(cafe, 1, beans, 17_999)
  await expect(pay()).rejects.toThrow(/Cappuccino .*Insufficient stock/)
  await send(cafe, 2, beans, 1)
  expect(await pay()).toEqual(await pay())
  expect(await lots()).toMatchObject([
    { siteId: bakery, remaining: 20_000 }, { code: milk, remaining: 0 },
    { code: beans, remaining: 0 }, { code: beans, remaining: 0 },
  ])
  expect((await store.inventory.read()).balances).toMatchObject([{ name: 'Coffee beans', available: 20 }])
  expect((await store.materialTrace.read(beans)).sales).toMatchObject([{ sold: 1, used: 18 }])
})

test('PUR-05 use just the shared portion of a mixed receipt without reassigning old picks', async () => {
  const { store, send, bakery, cafe, pay, lots } = await setup()
  await send(bakery, 0, beans, 6_501)
  await send(cafe, 0, beans, 12_501)
  await send(cafe, 1, milk, 120_000)
  const material = { name: 'Coffee beans', kind: 'ingredient' as const }
  await store.materials.receive({ ...material, operationId: randomUUID(), quantity: 6 }, 'chef')
  await pay()
  const { balances, revision } = await store.inventory.read()
  expect(balances).toMatchObject([{ available: 7.002, used: 5.499 }])
  const issue = { ...material, operationId: randomUUID(), reason: 'Production', revision }
  await expect(store.materialIssues.save({ ...issue, quantity: 8 }, 'chef')).rejects.toThrow(/Insufficient/)
  await store.materialIssues.save({ ...issue, quantity: 7 }, 'chef')
  expect((await store.inventory.read()).balances).toMatchObject([{ available: 0.002 }])
  expect((await lots()).every(row => !row.remaining)).toBe(true)
})

test('PUR-05 bakery issues cannot use even an entire unopened café lot', async () => {
  const { store, send, cafe } = await setup()
  await send(cafe, 0, beans, 30_000)
  const { revision } = await store.inventory.read()
  await expect(store.materialIssues.save({
    operationId: randomUUID(), quantity: 1, name: 'Coffee beans', kind: 'ingredient', reason: 'Test', revision,
  }, 'chef')).rejects.toThrow(/existing material/)
})

const flour = 'ING-0001'
type Store = Awaited<ReturnType<typeof openStore>>

async function breadPlan(store: Store) {
  const bread = { productId: 'bread', menuRevision: 0 }
  await store.recipes.save({ ...bread, operationId: randomUUID(), revision: 1, change: { action: 'yield', units: 10 } })
  const batch = await store.batches.save({
    ...bread, operationId: randomUUID(), recipeRevision: 2, manufactured: date, days: 2, quantity: 10,
  })
  for (const { name, grams } of batch.ingredients) {
    if (name.toLowerCase() === 'wheat flour') continue
    await store.materials.receive({ operationId: randomUUID(), kind: 'ingredient', name, quantity: grams }, 'chef')
  }
  const schedule = { expectedReadyAt: date + 'T18:00+05:30', revision: 0 }
  return (inventoryRevision?: string) => store.batches.schedule(batch.number, {
    ...schedule, ...(inventoryRevision ? { inventoryRevision, shortageReason: 'Weighed before receipt was recorded' } : {}),
  }, 'chef')
}

test('PUR-05 starting a bakery mix picks its own flour once, before the invoice', async () => {
  const { store, lots, bakery, cafe, send } = await setup()
  const start = await breadPlan(store)
  await send(cafe, 0, flour, 510_000)
  await expect(start()).rejects.toThrow(/flour/i)
  await send(bakery, 0, flour, 500_501)
  const batch = await start()
  expect(await start()).toEqual(batch)
  await store.batches.complete(batch.number, 9, 'chef')
  expect(await lots()).toMatchObject([
    { siteId: cafe, remaining: 510_000 }, { siteId: bakery, remaining: 501, unbilled: 500_501 },
  ])
})

test('PUR-05 offset a documented legacy shortfall only once across sites', async () => {
  const { store, lots, bakery, cafe, send } = await setup()
  const start = await breadPlan(store)
  await start((await store.inventory.read()).revision)
  expect(await send(bakery, 0, flour, 600_000)).toMatchObject({ priorDeficit: 500_000 })
  expect((await send(cafe, 0, flour, 600_000)).priorDeficit).toBeUndefined()
  expect(await lots()).toMatchObject([
    { siteId: bakery, available: 100_000 }, { siteId: cafe, available: 600_000 },
  ])
})

test('PUR-05 a sub-gram lot can be held and approved for disposal exactly once', async () => {
  const { store, send, lots, bakery } = await setup()
  const { operationId: receiptId } = await send(bakery, 0, flour, 501)
  const { revision } = await store.inventory.read()
  const report = await store.inventory.save({
    operationId: randomUUID(), revision, action: 'dispose', receiptId,
    name: 'Wheat flour', kind: 'ingredient', quantity: 0.501, reason: 'Contaminated',
  }, 'chef')
  expect(await lots()).toMatchObject([{ remaining: 501, available: 0 }])
  const decision = {
    revision: (await store.inventory.read()).revision, operationId: randomUUID(),
    action: 'approve' as const, reportId: report.operationId,
  }
  const saved = await store.inventory.save(decision, actor.username)
  expect(await store.inventory.save(decision, actor.username)).toEqual(saved)
  expect(await lots()).toMatchObject([{ remaining: 0, available: 0, unbilled: 501 }])
})

test('PUR-09 the same operation cannot deliver via the shared and site paths', async () => {
  const { store, bakery, send } = await setup()
  const site = await send(bakery, 0, beans, 1000)
  const row = { kind: 'ingredient' as const, quantity: 1, name: 'Coffee beans' }
  await expect(store.materials.receive({ ...row, operationId: site.operationId }, actor.username)).rejects.toThrow(/site stock/)
  const quick = await store.materials.receive({ ...row, operationId: randomUUID() }, actor.username)
  const input = { operationId: quick.operationId, siteId: bakery, revision: 1, change: site.change }
  await expect(store.supply.save(input, actor)).rejects.toThrow(/material stock/)
  expect((await store.inventory.read()).balances).toMatchObject([{ available: 2 }])
})

test('PUR-05 an outlet delivery cannot offset a shortage from the bakery', async () => {
  const { store, lots, cafe, send } = await setup()
  const start = await breadPlan(store)
  await start((await store.inventory.read()).revision)
  const received = await send(cafe, 0, flour, 510_000)
  expect(received.priorDeficit).toBeUndefined()
  expect(await lots()).toMatchObject([{ siteId: cafe, available: 510_000 }])
  expect((await store.inventory.read()).balances).toContainEqual(expect.objectContaining({ name: 'Wheat flour', available: -500 }))
})
