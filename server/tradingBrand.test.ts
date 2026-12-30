import { payReviewed, stockCoffee } from '../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { defaultSettings } from '../shared/settings'
import { buildSignedInApp } from '../tests/fixture-app'
import { openStore } from './store'

const url = '/api/company/brand'
const name = 'Nu’Ark Café'
const clock = () => new Date('2026-12-19T10:00:00Z')
type Store = Awaited<ReturnType<typeof openStore>>

function setup(store: Store) {
  return store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, 'owner')
}

function rename(store: Store, businessName: string) {
  return store.settings.write('general', { ...defaultSettings.general, businessName })
}

test('brand confirmation requires an existing company and the actual saved name', async () => {
  const store = await openStore()
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const input = { id: randomUUID(), companyId: randomUUID(), name }
  const put = (payload: object) => app.inject({ method: 'PUT', url, payload })
  expect((await app.inject(url)).json()).toBeNull()
  await rename(store, name)
  expect((await put(input)).statusCode).toBe(409)
  const company = await setup(store)
  expect((await put(input)).statusCode).toBe(409)
  const review = { ...input, companyId: company.id }
  expect((await put({ ...review, actor: 'owner' })).statusCode).toBe(400)
  await rename(store, 'Changed while reviewing')
  expect((await put(review)).statusCode).toBe(409)
  expect((await app.inject(url)).json()).toBeNull()
  expect((await store.activity.read({ search: 'Trading brand linked' })).events).toHaveLength(0)
})

test('concurrent brand requests return one approved result and reject another command, payload or actor', async () => {
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const company = await setup(store)
  const input = { id: randomUUID(), companyId: company.id, name: defaultSettings.general.businessName }
  const put = (payload: typeof input) => app.inject({ method: 'PUT', url, payload })
  const [first, retry] = await Promise.all([put(input), put(input)])
  expect([first.statusCode, retry.statusCode]).toEqual([200, 200])
  expect(first.json()).toEqual(retry.json())
  expect(retry.json()).toEqual({
    companyId: company.id, nameAtLink: input.name, currentName: input.name, linkedAt: clock().toISOString(),
  })
  expect((await put({ ...input, id: randomUUID() })).statusCode).toBe(409)
  expect((await put({ ...input, companyId: randomUUID() })).statusCode).toBe(409)
  expect((await put({ ...input, name })).statusCode).toBe(409)
  await expect(store.company.linkBrand(input, 'another-owner')).rejects.toMatchObject({ statusCode: 409 })
  expect((await app.inject(url)).json()).toEqual(first.json())
  const events = (await store.activity.read({ search: 'Trading brand linked' })).events
  expect(events).toMatchObject([{ actor: 'fixture-owner', details: input.name, links: [input.id, company.id] }])
})

test('a rebrand and restart preserve the linked name, retry result, company and issued receipt', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'trading-brand-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const store = await openStore(dir, clock)
  const company = await setup(store)
  await rename(store, name)
  await stockCoffee(store, 1)
  await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] })
  const sales = await store.today()
  const input = { id: randomUUID(), companyId: company.id, name }
  const approved = await store.company.linkBrand(input, 'owner')
  await store.settings.write('branding', { ...defaultSettings.branding, primaryLogo: 'nuark' })
  await rename(store, 'Renamed café')
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  expect(await reopened.company.brand()).toEqual({ ...approved, currentName: 'Renamed café', nameAtLink: name })
  expect(await reopened.company.linkBrand(input, 'owner')).toEqual(approved)
  expect(await reopened.company.read()).toEqual(company)
  expect(await reopened.today()).toEqual(sales)
  expect((await reopened.activity.read({ search: input.id })).events).toHaveLength(1)
}, 60_000)
