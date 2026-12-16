import { randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { batchLocations } from '../../shared/batches'
import { purchaseSchema, type PurchaseInput } from '../../shared/purchases'
import { buildApp } from '../app'
import { openStore } from './index'

type Store = Awaited<ReturnType<typeof openStore>>
const clock = () => new Date('2026-12-16T18:29:59Z')
const barcode = '000123456789'
const conflict = { statusCode: 409 }

async function purchase(store: Store): Promise<PurchaseInput> {
  const product = { stockMode: 'purchased' as const, name: 'Chilled juice', category: 'Drinks', price: 4500, barcode, active: true }
  const menu = await store.menu.save({ operationId: randomUUID(), product, revision: 0 })
  return {
    productId: menu.products.find(item => item.barcode === barcode)!.id, menuRevision: menu.revision,
    operationId: randomUUID(), quantity: 2, lot: 'S-004', manufactured: '2026-12-14', expiry: '2026-12-16',
  }
}

test.each([
  { lot: ' ' }, { lot: 'abc\nxyz' }, { lot: 'x'.repeat(65) }, { quantity: 0 }, { quantity: 1.5 }, { quantity: 1000 },
  { manufactured: '2026-12-17' }, { expiry: '2026-02-30' }, { barcode }, { receivedBy: 'someone else' },
])('rejects invalid delivery data %j', change => {
  const input = {
    operationId: randomUUID(), menuRevision: 1, productId: 'juice', lot: 'S-1', quantity: 3,
    manufactured: '2026-12-03', expiry: '2026-12-16',
  }
  expect(purchaseSchema.safeParse({ ...input, ...change }).success).toBe(false)
})

test('a purchased lot can be sold on its expiry date and the remainder expires at local midnight', async () => {
  let now = clock()
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  const input = await purchase(store)
  const { productId, menuRevision } = input
  const plan = await store.purchases.receive(input, 'barista')
  expect(plan.purchase).toEqual({ lot: input.lot, receivedBy: 'barista', receivedAt: now.toISOString(), barcode })
  expect(plan.materialUse).toBeUndefined()
  expect(plan.production).toBeUndefined()
  expect(batchLocations(plan)).toEqual({ bakery: 0, transit: 0, received: 2 })
  const operationId = randomUUID()
  const items = [{ productId, quantity: 1 }]
  await store.stock.reserve({ command: randomUUID(), orderId: operationId, items, scan: plan.number })
  const sale = await store.checkout({ operationId, service: 'Takeaway', items, menuRevision })
  expect(sale.batches).toEqual([{ batch: plan.number, productId, quantity: 1 }])
  expect((await store.stock.read())[productId].outlet).toBe(1)
  now = new Date('2026-12-16T18:30:00Z')
  expect((await store.stock.read())[productId].outlet).toBe(0)
  expect((await store.closing.view(false)).preview.stock).toMatchObject([{
    bakery: 0, outlet: 1, sold: 1, transit: 0, produced: 0, purchase: { lot: input.lot, received: 2 },
  }])
  await expect(store.purchases.receive({ ...input, operationId: randomUUID() }, 'barista')).rejects.toMatchObject(conflict)
}, 30_000)

async function firstDelivery(dir: string) {
  const store = await openStore(dir, clock)
  try {
    const input = await purchase(store)
    const receive = () => store.purchases.receive(input, 'barista')
    const [original, retry] = await Promise.all([receive(), receive()])
    expect(retry).toEqual(original)
    await expect(store.purchases.receive(input, 'helper')).rejects.toMatchObject(conflict)
    await expect(store.purchases.receive({ ...input, quantity: 1 }, 'barista')).rejects.toMatchObject(conflict)
    await store.waste.report(original.number, 'outlet', {
      operationId: randomUUID(), photo: 'evidence', quantity: 1, reason: 'Damaged bottle',
    }, 'barista')
    expect(await receive()).toEqual(original)
    expect((await store.stock.read())[input.productId].outlet).toBe(1)
    return { original, input }
  } finally { await store.close() }
}

test('a retry after waste, expiry and restart returns one original delivery', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-purchases-'))
  try {
    const { original, input } = await firstDelivery(dir)
    const store = await openStore(dir, () => new Date('2026-12-20T08:00:00Z'))
    try {
      expect(await store.purchases.receive(input, 'barista')).toEqual(original)
      expect((await store.batches.read()).plans).toMatchObject([{ number: original.number, waste: [{ quantity: 1 }] }])
      expect((await store.stock.read())[input.productId].outlet).toBe(0)
    } finally { await store.close() }
  } finally { await rm(dir, { recursive: true, force: true }) }
}, 30_000)

test('failed reviews leave no stock, intentional repeat deliveries get their own batches', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const input = await purchase(store)
  const receive = (fields: Partial<PurchaseInput>) => store.purchases.receive({ ...input, ...fields }, 'barista')
  await expect(receive({ productId: 'bread' })).rejects.toMatchObject(conflict)
  await expect(receive({ productId: 'coffee' })).rejects.toMatchObject(conflict)
  await expect(receive({ menuRevision: 0 })).rejects.toMatchObject(conflict)
  await expect(receive({ expiry: '2026-12-15' })).rejects.toMatchObject(conflict)
  await expect(receive({ manufactured: '2026-12-17', expiry: '2026-12-17' })).rejects.toMatchObject({ statusCode: 400 })
  expect((await store.batches.read()).plans).toHaveLength(0)
  const first = await receive({ manufactured: input.expiry })
  const second = await receive({ manufactured: input.expiry, operationId: randomUUID() })
  expect(second.number).not.toBe(first.number)
  expect((await store.stock.read())[input.productId].outlet).toBe(4)
}, 30_000)

test('archiving a purchased item rejects new deliveries without undoing a prior receipt', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const input = await purchase(store)
  const original = await store.purchases.receive(input, 'barista')
  const { products, revision } = await store.menu.read()
  const product = products.find(item => item.id === input.productId)!
  const menu = await store.menu.save({ operationId: randomUUID(), revision, product: { ...product, active: false } })
  const another = { ...input, operationId: randomUUID(), menuRevision: menu.revision }
  await expect(store.purchases.receive(another, 'barista')).rejects.toMatchObject(conflict)
  expect(await store.purchases.receive(input, 'barista')).toEqual(original)
  expect((await store.batches.read()).plans).toEqual([original])
}, 30_000)

function receiverApp(store: Store, password: string) {
  const salt = Buffer.alloc(16, 3)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  return buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: 'baker', role: 'chef', verifier }, { username: 'helper', role: 'receiving-helper', verifier },
  ] })
}

test('only a receiving account can post a delivery and the session identifies the receiver', async () => {
  const store = await openStore(undefined, clock)
  const password = randomUUID()
  const app = receiverApp(store, password)
  onTestFinished(async () => { await app.close(); await store.close() })
  const payload = await purchase(store)
  const url = '/api/purchases'
  async function login(username: string) {
    const response = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(response.statusCode).toBe(200)
    return String(response.headers['set-cookie']).split(';')[0]
  }
  const put = (cookie: string, data = payload) => app.inject({ method: 'PUT', url, payload: data, headers: { cookie } })
  expect((await put('')).statusCode).toBe(401)
  expect((await put(await login('baker'))).statusCode).toBe(403)
  const cookie = await login('helper')
  expect((await put(cookie, { ...payload, lot: '' })).statusCode).toBe(400)
  const result = await put(cookie)
  expect(result.statusCode).toBe(200)
  expect(result.json().purchase.receivedBy).toBe('helper')
  expect((await store.batches.read()).plans).toHaveLength(1)
}, 30_000)
