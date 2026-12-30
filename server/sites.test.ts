import { payReviewed, stockCoffee } from '../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { defaultSettings } from '../shared/settings'
import { siteInputSchema, type SiteInput } from '../shared/site'
import { buildSignedInApp } from '../tests/fixture-app'
import { openStore } from './store'

const url = '/api/company/sites'
const clock = () => new Date('2026-12-19T10:00:00Z')
type Store = Awaited<ReturnType<typeof openStore>>

function bakery(companyId: string): SiteInput {
  return { id: randomUUID(), companyId, code: ' bak ', stateCode: '27', location: ' Market Road ', activities: ['bakery'] }
}

async function company(store: Store) {
  const result = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, 'owner')
  return result.id
}

async function setup(store: Store) {
  const companyId = await company(store)
  await store.company.linkBrand({ id: randomUUID(), companyId, name: defaultSettings.general.businessName }, 'owner')
  return bakery(companyId)
}

test.each([
  { code: 'B' }, { code: 'B001234567890' }, { code: 'BA K' }, { code: 'a*%' }, { location: ' ' },
  { location: 'Floor\nRoad' }, { location: '1'.repeat(161) }, { stateCode: '99' }, { stateCode: 'toString' },
  { activities: ['bakery', 'bakery'] }, { activities: [] }, { activities: ['goods'] }, { actor: 'owner' },
  { gstin: 'unreviewed' },
])('rejects incomplete or invalid site input %j', fields => {
  expect(siteInputSchema.safeParse({ ...bakery(randomUUID()), ...fields }).success).toBe(false)
})

test('site creation requires a saved company and its linked brand', async () => {
  const store = await openStore()
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const add = (payload: SiteInput) => app.inject({ method: 'PUT', url, payload })
  expect((await add(bakery(randomUUID()))).statusCode).toBe(409)
  const input = bakery(await company(store))
  expect((await add(input)).statusCode).toBe(409)
  expect((await add({ ...input, stateCode: '99' })).statusCode).toBe(400)
  expect((await app.inject(url)).json()).toEqual([])
  expect((await store.activity.read({ search: 'Operating site' })).events).toHaveLength(0)
})

test('canonical code and actor protect a concurrent site confirmation and lost response', async () => {
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const input = await setup(store)
  const put = (payload: SiteInput) => app.inject({ method: 'PUT', url, payload })
  expect((await put({ ...input, companyId: randomUUID() })).statusCode).toBe(409)
  const [first, replay] = await Promise.all([put(input), put({ ...input, code: 'BAK' })])
  expect([first.statusCode, replay.statusCode]).toEqual([200, 200])
  const saved = replay.json()
  expect(first.json()).toEqual(saved)
  expect(saved).toEqual({ ...input, id: expect.any(String), code: 'BAK', location: 'Market Road', createdAt: clock().toISOString() })
  expect(saved.id).not.toEqual(input.id)
  expect((await put(input)).json()).toEqual(saved)
  expect((await put({ ...input, activities: ['retail'] })).statusCode).toBe(409)
  expect((await put({ ...input, id: randomUUID(), code: ' bAk' })).statusCode).toBe(409)
  await expect(store.company.addSite(input, 'other')).rejects.toMatchObject({ statusCode: 409 })
  expect((await app.inject(url)).json()).toEqual([saved])
  const events = (await store.activity.read({ search: 'Operating site added' })).events
  expect(events).toMatchObject([{ actor: 'fixture-owner', links: [input.id, input.companyId, saved.id] }])
})

test('racing proposals with the same code create one site and one audit', async () => {
  const store = await openStore()
  onTestFinished(() => store.close())
  const first = await setup(store)
  const other = { ...first, code: 'BaK', id: randomUUID(), location: 'Other premises' }
  const results = await Promise.allSettled([first, other].map(input => store.company.addSite(input, 'owner')))
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(result => result.status === 'rejected')?.reason).toMatchObject({ statusCode: 409 })
  expect(await store.company.sites()).toHaveLength(1)
  expect((await store.activity.read({ search: 'Operating site added' })).events).toHaveLength(1)
})

test('two sites sharing premises persist with separate IDs and activities without moving stock or changing sales', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'company-sites-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const store = await openStore(dir, clock)
  const input = await setup(store)
  await stockCoffee(store, 1)
  await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] })
  const sales = await store.today()
  const stock = await store.stock.read()
  const production = await store.company.addSite(input, 'owner')
  const cafe = await store.company.addSite({
    ...input, id: randomUUID(), code: 'CF-1', activities: ['cafe', 'retail', 'wholesale'],
  }, 'owner')
  expect(cafe.id).not.toEqual(production.id)
  expect(cafe.location).toEqual(production.location)
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  expect(await reopened.company.sites()).toEqual([production, cafe])
  expect(await reopened.company.addSite(input, 'owner')).toEqual(production)
  expect(await reopened.today()).toEqual(sales)
  expect(await reopened.stock.read()).toEqual(stock)
  expect((await reopened.activity.read({ search: 'Operating site added' })).events).toHaveLength(2)
}, 60_000)
