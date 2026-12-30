import { payReviewed, reviewed, stockCoffee } from '../tests/cleared-sale'
import { randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import type { MappingPreview } from '../shared/mapping'
import { defaultSettings } from '../shared/settings'
import { openBakeryFixture } from '../tests/bakery-store'
import { buildSignedInApp } from '../tests/fixture-app'
import { buildApp } from './app'
import { openStore } from './store'

const url = '/api/company/mapping'
const clock = () => new Date('2026-12-18T18:35:00Z')
const day = '2026-12-19'
const actor = 'owner'
const gstin = '27ABCDE1234F1Z5'
const legalName = 'Example Foods Private Limited'
type Store = Awaited<ReturnType<typeof openStore>>

async function setup({ company }: Store) {
  const identity = await company.create({ id: randomUUID(), expected: null, companyType: 'private-limited', legalName }, actor)
  const companyId = identity.id
  await company.linkBrand({ id: randomUUID(), companyId, name: defaultSettings.general.businessName }, actor)
  const common = { companyId, stateCode: '27', location: 'Market Road' }
  const bakery = await company.addSite({ ...common, id: randomUUID(), code: 'BAK', activities: ['bakery'] }, actor)
  const cafe = await company.addSite({ ...common, id: randomUUID(), code: 'CAF', activities: ['cafe', 'retail'] }, actor)
  for (const siteId of [bakery.id, cafe.id]) {
    await company.recordRegistration({ id: randomUUID(), siteId, status: 'registered', gstin, from: day, through: day }, actor)
  }
}

function sale(menuRevision = 0) {
  return { operationId: randomUUID(), service: 'Dine in' as const, items: [{ productId: 'coffee', quantity: 1 }], menuRevision }
}

async function history(store: Store) {
  await stockCoffee(store)
  await payReviewed(store, sale())
  await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'Mills', invoiceNumber: 'INV-1', invoiceDate: '2026-12-17',
    lines: [{ code: 'ING-0001', quantity: 5000, amount: 20000, tax: 1000 }],
  }, actor)
  const plan = { productId: 'bread', menuRevision: 0, recipeRevision: 1, quantity: 14, manufactured: day, days: 7 }
  const completed = await store.batches.save({ ...plan, operationId: randomUUID() })
  await store.batches.complete(completed.number, 10)
  await store.batches.save({ ...plan, operationId: randomUUID() })
  const product = { stockMode: 'purchased' as const, name: 'Juice', category: 'Drinks', price: 4000, active: true }
  const menu = await store.menu.save({ operationId: randomUUID(), product, revision: 0 })
  await store.purchases.receive({
    productId: menu.products.find(item => item.name === product.name)!.id, menuRevision: menu.revision,
    operationId: randomUUID(), quantity: 2, lot: 'S-004', manufactured: day, expiry: '2026-12-26',
  }, actor)
}

async function originals(store: Store) {
  return {
    sales: await store.today(), stock: await store.stock.read(), plans: await store.batches.read(),
    bills: await store.materialBills.read(), activity: await store.activity.read({ search: '' }),
    registrations: await store.company.registrations(), sites: await store.company.sites(),
  }
}

function checkPreview(preview: MappingPreview) {
  const zero = { count: 0, total: 0 }
  const sales = { count: 1, total: 12000 }
  const bills = { count: 1, total: 21000 }
  const batches = { count: 1, total: 10 }
  expect(preview).toMatchObject({ companyName: legalName, linked: true, page: 1, pages: 1 })
  expect(preview.groups).toEqual([
    { kind: 'sale', source: sales, candidate: sales, unresolved: zero },
    { kind: 'bill', source: bills, candidate: zero, unresolved: bills },
    { kind: 'batch', source: batches, candidate: batches, unresolved: zero },
  ])
  expect(preview.rows).toMatchObject([
    { kind: 'sale', reference: 'Receipt #1', date: day, siteCode: 'CAF', gstin, reason: null },
    { kind: 'bill', reference: 'Mills · INV-1', date: '2026-12-17', siteCode: null, reason: expect.any(String) },
    { kind: 'batch', reference: 'Batch #1', date: day, amount: 10, siteCode: 'BAK', gstin, reason: null },
  ])
}

async function newSaleWithRetry(store: Store) {
  const input = sale(1)
  await stockCoffee(store)
  Object.assign(input, await reviewed(store, input))
  const paid = await store.checkout(input)
  expect(paid.number).toBe(2)
  expect(await store.checkout(input)).toEqual(paid)
}

test('read-only preview reconciles actual output and gross bills, then preserves originals across restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mapping-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const store = await openBakeryFixture(dir, clock)
  await history(store)
  await setup(store)
  const before = await originals(store)
  const preview = await store.company.previewMapping()
  checkPreview(preview)
  expect(await store.company.previewMapping()).toEqual(preview)
  expect(await originals(store)).toEqual(before)
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  expect(await reopened.company.previewMapping()).toEqual(preview)
  expect(await originals(reopened)).toEqual(before)
  await newSaleWithRetry(reopened)
  const after = await reopened.company.previewMapping()
  expect(after.groups[0].candidate).toEqual({ count: 2, total: 24000 })
  expect(after.rows.slice(1)).toEqual(preview.rows)
  expect((await reopened.today()).sales[1]).toEqual(before.sales.sales[0])
  expect(await reopened.materialBills.read()).toEqual(before.bills)
}, 60_000)

test('an incomplete counter lists unresolved sales across dates and pages with unchanged full totals', async () => {
  let now = clock()
  const store = await openStore(undefined, () => now)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  expect((await app.inject(url)).json()).toMatchObject({ companyName: null, rows: [], page: 1, pages: 1 })
  for (const query of ['page=0', 'page=-1', 'page=2.3', 'page=1&page=2', 'unknown=1']) {
    expect((await app.inject(url + '?' + query)).statusCode).toBe(400)
  }
  await stockCoffee(store)
  await payReviewed(store, sale())
  now = new Date('2026-12-21T00:00Z')
  for (let i = 0; i < 20; i++) await payReviewed(store, sale())
  const first = (await app.inject(url)).json<MappingPreview>()
  const second = (await app.inject(url + '?page=2')).json<MappingPreview>()
  expect(first.rows).toHaveLength(20)
  expect(first.groups[0].unresolved).toEqual({ count: 21, total: 252000 })
  expect(first.groups).toEqual(second.groups)
  expect(second.rows).toMatchObject([{ reference: 'Receipt #1', date: day, reason: expect.any(String) }])
})

test('a Barista cannot inspect the preview', async () => {
  const store = await openStore()
  const password = randomUUID()
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: actor, role: 'admin', verifier }, { username: 'sam', role: 'cashier', verifier },
  ] })
  onTestFinished(async () => { await app.close(); await store.close() })
  await setup(store)
  expect((await app.inject(url)).statusCode).toBe(401)
  const login = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'sam', password } })
  const headers = { cookie: String(login.headers['set-cookie']).split(';')[0] }
  const denied = await app.inject({ url, headers })
  expect(denied.statusCode).toBe(403)
  expect(denied.body).not.toContain(legalName)
})
