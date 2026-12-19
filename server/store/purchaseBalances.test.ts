import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { openBakeryFixture } from '../../tests/bakery-store'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>
const day = '2026-12-16'
const clock = () => new Date(day + 'T12:30:00Z')

async function receiveJuice(store: Store) {
  const menu = await store.menu.save({
    operationId: randomUUID(), revision: 0,
    product: { name: 'Orange juice', category: 'Drinks', active: true, price: 4000, barcode: '002600', stockMode: 'purchased' },
  })
  const productId = menu.products.find(item => item.barcode === '002600')!.id
  const plan = await store.purchases.receive({
    operationId: randomUUID(), productId, menuRevision: menu.revision, lot: 'B-25',
    quantity: 6, manufactured: '2026-12-15', expiry: day,
  }, 'cashier')
  return plan
}

async function sellAndReserve(store: Store, productId: string, menuRevision: number) {
  const operationId = randomUUID()
  const items = [{ productId, quantity: 2 }]
  await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
  await store.checkout({ operationId, service: 'Takeaway', menuRevision, items })
  await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items: [{ productId, quantity: 1 }] })
}

test('receiving uncoded products keeps separate balances and replays the selected lot once', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const product = { category: 'Drinks', active: true, price: 4000, stockMode: 'purchased' as const }
  await store.menu.save({ operationId: randomUUID(), revision: 0, product: { ...product, name: 'Lime Soda' } })
  const menu = await store.menu.save({ operationId: randomUUID(), revision: 1, product: { ...product, name: 'Berry Soda' } })
  const lime = menu.products.find(item => item.name === 'Lime Soda')!
  const berry = menu.products.find(item => item.name === 'Berry Soda')!
  const input = {
    operationId: randomUUID(), productId: berry.id, menuRevision: menu.revision,
    quantity: 2, lot: 'B-25', manufactured: '2026-12-15', expiry: day,
  }
  const receive = () => store.purchases.receive(input, 'cashier')
  const [original, retry] = await Promise.all([receive(), receive()])
  expect(original.purchase).not.toHaveProperty('barcode')
  expect(retry).toStrictEqual(original)
  await store.purchases.receive({ ...input, operationId: randomUUID(), productId: lime.id, quantity: 3 }, 'cashier')
  expect((await store.batches.read()).plans).toHaveLength(2)
  const stock = await store.stock.read()
  expect(stock[berry.id].outlet).toBe(2)
  expect(stock[lime.id].outlet).toBe(3)
}, 30_000)

test('a supplier lot reconciles in the outlet alongside bakery output without increasing production', async () => {
  const store = await openBakeryFixture(undefined, clock)
  onTestFinished(() => store.close())
  const bakery = await store.batches.save({
    operationId: randomUUID(), productId: 'bread', quantity: 3, manufactured: day, days: 7, menuRevision: 0, recipeRevision: 1,
  })
  await store.batches.complete(bakery.number, 3)
  const lot = await receiveJuice(store)
  await sellAndReserve(store, lot.productId, lot.menuRevision)
  const damage = { operationId: randomUUID(), quantity: 1, reason: 'Cracked', photo: 'evidence' }
  await store.waste.report(lot.number, 'outlet', damage, 'cashier')
  await store.waste.decide(lot.number, damage.operationId, 'approved', 'owner')

  const totals = { purchase: { lot: 'B-25', received: 6 }, produced: 0, sold: 2, reserved: 1, waste: 1, outlet: 3, bakery: 0, transit: 0 }
  const dashboard = await store.dashboard.read(true)
  expect(dashboard.batches).toMatchObject([
    { ...totals, number: lot.number, planned: 0, availableOutlet: 2, expiry: day },
    { number: bakery.number, produced: 3, bakery: 3 },
  ])
  const { preview } = await store.closing.view(false)
  expect(preview.stock).toMatchObject([{ batch: bakery.number, produced: 3 }, { ...totals, batch: lot.number }])
  expect(await store.dashboard.read(true)).toEqual(dashboard)
}, 30_000)

test('a depleted purchase counts as activity on its receipt day only, regardless of supplier manufacture date', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const lot = await receiveJuice(store)
  const operationId = randomUUID()
  const items = [{ productId: lot.productId, quantity: lot.quantity }]
  await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
  await store.checkout({ operationId, service: 'Takeaway', menuRevision: lot.menuRevision, items })
  expect((await store.closing.view(false)).preview.stock).toMatchObject([{ purchase: { received: 6 }, produced: 0, outlet: 0 }])
  expect((await store.closing.view(true)).preview.stock).toEqual([])
}, 30_000)
