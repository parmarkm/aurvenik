import { approveRecipe, reviewed } from '../../tests/cleared-sale'
import { createHash, randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { Customer, CustomerRef } from '../../shared/customers'
import { bread, coffee, payment, request, type Store } from '../../tests/cart-fixture'
import {
  customerClock, customerInput, customerLookup, customerOwner, editCustomer, setupCustomers,
} from '../../tests/customerFixture'
import { checkout } from './checkout'
import { openStore } from './index'
import { preparePracticeStock } from './practiceStock'
import { createSales, insertSale } from './saleRows'

const actor = customerOwner.username
const conflict = { statusCode: 409 }
const stale = { statusCode: 422, message: expect.stringMatching(/^Customer /) }
const ref = ({ id, revision }: Customer): CustomerRef => ({ id, revision })
const lookup = (store: Store, customer: Customer) => store.customers.lookup(customerLookup(customer), customerOwner)

async function setup(path?: string) {
  const store = await openStore(path, customerClock, true)
  if (!path) onTestFinished(() => store.close())
  await setupCustomers(store)
  await preparePracticeStock(store)
  await approveRecipe(store, 'coffee')
  const customer = await store.customers.save(customerInput(), customerOwner)
  const cart = request([bread, coffee])
  await store.stock.reserve(cart, actor)
  return { store, customer, order: payment(cart) }
}

async function verifyRedaction(store: Store, customer: Customer, operationId: string) {
  const activity = await store.activity.read({ search: operationId })
  const sales = await store.today()
  expect(sales.count).toBe(1)
  const publicData = JSON.stringify([activity.events, sales])
  for (const field of [customer.profile.phone, customer.profile.name, customer.id]) {
    expect(publicData).not.toContain(field)
  }
}

async function linkedClaim() {
  const { store, customer, order } = await setup()
  const claim = await reviewed(store, { ...order, claimId: randomUUID() }, actor)
  await store.carts.claim(claim, actor)
  const linked = { ...claim, linkConsent: 'DPDP-1' as const, customer: ref(customer) }
  await expect(store.checkout({ ...claim, customer: ref(customer) }, actor)).rejects.toThrow(/permission/)
  expect((await store.today()).count).toBe(0)
  return { store, customer, order, claim, linked }
}

test('linked retries protect customer, revision and operator and consume the cart only once', async () => {
  const { store, customer, order, claim, linked } = await linkedClaim()
  const { revision, id } = customer
  const reordered = { ...claim, linkConsent: 'DPDP-1' as const, items: [...order.items].reverse(), customer: { revision, id } }
  const [sale, retry] = await Promise.all([store.checkout(linked, actor), store.checkout(reordered, actor)])
  expect(retry).toEqual(sale)
  expect(await store.checkout({ ...claim, customer: ref(customer) }, actor)).toEqual(sale)
  expect(sale).not.toHaveProperty('customer')
  expect(sale.total).toBe(30000)
  expect((await store.stock.read()).bread.outlet).toBe(11)
  const { movements } = await store.inventory.read()
  const usage = movements.filter(row => row.sale?.receipt === sale.number).map(row => row.quantity)
  expect(usage.sort((a, b) => a - b)).toEqual([-240, -36])
  await expect(store.checkout(claim, actor)).rejects.toMatchObject(conflict)
  await expect(store.checkout(linked, 'other')).rejects.toMatchObject(conflict)
  await expect(store.checkout({ ...linked, menuRevision: 1 }, actor)).rejects.toMatchObject(conflict)
  for (const changed of [{ id: randomUUID(), revision }, { id, revision: revision + 1 }]) {
    await expect(store.checkout({ ...claim, customer: changed }, actor)).rejects.toMatchObject(conflict)
  }
  const { number, service, lines, total, createdAt } = sale
  expect((await lookup(store, customer)).orders).toEqual([{ number, service, lines, total, createdAt }])
  await verifyRedaction(store, customer, order.operationId)
}, 30_000)

test('a stale link rolls back the entire held payment and explicit walk-in cannot be relinked later', async () => {
  const { store, customer, order } = await setup()
  await store.holds.hold({ ...order, label: 'Pickup' }, actor)
  const claim = { operationId: order.operationId, claimId: randomUUID() }
  const { reviewRef } = await reviewed(store, { ...order, cartCommand: undefined }, actor)
  Object.assign(claim, { reviewRef })
  await store.holds.claim(claim, actor)
  const payment = { ...claim, items: order.items, menuRevision: order.menuRevision, service: order.service }
  const updated = await store.customers.save(editCustomer(customer, { contact: true }), customerOwner)
  const inventory = await store.inventory.read()
  const stock = await store.stock.read()
  await expect(store.checkout({ ...payment, customer: ref(updated) }, 'unknown')).rejects.toMatchObject({ statusCode: 403 })
  await expect(store.checkout({ ...payment, customer: ref(customer) }, actor)).rejects.toMatchObject(stale)
  expect(await store.holds.list()).toMatchObject([order])
  expect(await store.inventory.read()).toEqual(inventory)
  expect(await store.stock.read()).toEqual(stock)
  expect((await store.today()).count).toBe(0)
  expect((await lookup(store, updated)).orders).toEqual([])
  const receipt = await store.checkout(payment, actor)
  expect(receipt).toMatchObject({ number: 1, total: 30000 })
  expect(await store.holds.list()).toEqual([])
  await expect(store.checkout({ ...payment, customer: ref(updated) }, actor)).rejects.toMatchObject(conflict)
  expect((await lookup(store, updated)).orders).toEqual([])
}, 30_000)

test('reopening after a phone correction keeps history with its customer and replays the paid receipt', async () => {
  const path = await mkdtemp(join(tmpdir(), 'customer-sale-'))
  onTestFinished(() => rm(path, { recursive: true, force: true }))
  const { store, customer, order } = await setup(path)
  const linked = await reviewed(store, { ...order, linkConsent: 'DPDP-1' as const, customer: ref(customer) }, actor)
  const sale = await store.checkout(linked, actor)
  const edit = editCustomer(customer, { phone: '+919876543211' })
  const changed = await store.customers.save(edit, customerOwner)
  const another = await store.customers.save(customerInput({ name: 'Different Visitor' }), customerOwner)
  await store.close()
  const recovered = await openStore(path, customerClock, true)
  onTestFinished(() => recovered.close())
  expect(await recovered.checkout(linked, actor)).toEqual(sale)
  expect((await lookup(recovered, changed)).orders).toMatchObject([{ number: sale.number, total: sale.total }])
  expect((await lookup(recovered, another)).orders).toEqual([])
  await verifyRedaction(recovered, changed, order.operationId)
}, 30_000)

test('pre-customer walk-in fingerprints replay without any profiles, accounts or company installed', async () => {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createSales)
  const service = 'Takeaway' as const
  const lines = [{ ...coffee, name: 'Cappuccino', price: 12000 }]
  const receipt = { service, total: 24000, lines, createdAt: customerClock().toISOString() }
  const claimId = randomUUID()
  const cartCommand = randomUUID()
  const legacy = [service, [['coffee', 2]]]
  const variants = [
    { input: {}, payload: legacy },
    { input: { claimId }, payload: [...legacy, claimId] },
    { input: { claimId, cartCommand }, payload: [...legacy, claimId, { cartCommand }] },
  ]
  for (const { input, payload } of variants) {
    const operationId = randomUUID()
    const fingerprint = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
    const paid = await insertSale(db, { operationId, receipt, businessDay: '2026-12-21', fingerprint })
    const order = { ...input, service, operationId, items: [coffee] }
    expect(await checkout(db, order, customerClock, actor)).toEqual(paid)
  }
}, 30_000)
