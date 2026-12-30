import { payReviewed, stockCoffee } from '../tests/cleared-sale'
import { randomUUID, scryptSync } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { registrationInputSchema, registrationOn, type RegistrationInput } from '../shared/registration'
import { defaultSettings } from '../shared/settings'
import { buildSignedInApp } from '../tests/fixture-app'
import { buildApp } from './app'
import { openStore } from './store'

const url = '/api/company/registrations'
const clock = () => new Date('2026-12-19T10:00:00Z')
const gstin = '27ABCDE1234F1Z5'
type Store = Awaited<ReturnType<typeof openStore>>

function proposal(siteId: string): RegistrationInput {
  return { id: randomUUID(), siteId, status: 'registered', gstin, from: '2026-04-01', through: '2027-03-31' }
}

async function setup({ company }: Store) {
  const identity = await company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, 'owner')
  const companyId = identity.id
  await company.linkBrand({ id: randomUUID(), companyId, name: defaultSettings.general.businessName }, 'owner')
  const location = { location: 'Market Road', stateCode: '27', companyId }
  const bakery = await company.addSite({ ...location, id: randomUUID(), code: 'BAK', activities: ['bakery'] }, 'owner')
  const cafe = await company.addSite({ ...location, id: randomUUID(), code: 'CAF', activities: ['cafe'] }, 'owner')
  return { bakery, cafe, identity }
}

test.each([
  { status: 'unknown' }, { status: 'unregistered' }, { gstin: '' }, { gstin: '27ABCDE1234F0Z5' },
  { gstin: '27ABCDE1234F1A5' }, { gstin: '27AB1DE1234F1Z5' }, { gstin: '27ABCDE1234F1Z' },
  { from: '2026-02-29' }, { from: '0000-01-01' }, { through: '2026-03-31' }, { actor: 'attacker' },
])('rejects malformed registration data %j', fields => {
  expect(registrationInputSchema.safeParse({ ...proposal(randomUUID()), ...fields }).success).toBe(false)
})

test('unknown, unregistered and registered dates stay distinct with inclusive boundaries', async () => {
  const store = await openStore()
  onTestFinished(() => store.close())
  const { bakery, cafe } = await setup(store)
  const first = proposal(bakery.id)
  const second: RegistrationInput = {
    ...proposal(bakery.id), from: '2027-04-01', through: '2027-04-01', status: 'unregistered', gstin: '',
  }
  const add = (input: RegistrationInput) => store.company.recordRegistration(input, 'owner')
  const unregistered = await add(second)
  const registered = await add(first)
  for (const [from, through] of [
    ['2026-02-01', first.from], [first.through, '2027-04-07'], ['2026-07-01', '2026-07-31'], ['2025-01-01', '2028-01-01'],
  ]) await expect(add({ ...second, id: randomUUID(), from, through })).rejects.toMatchObject({ statusCode: 409 })
  const history = await store.company.registrations()
  expect(history).toEqual([registered, unregistered])
  expect(registrationOn(history, cafe.id, first.from)).toBeUndefined()
  expect(registrationOn(history, bakery.id, '2026-03-31')).toBeUndefined()
  expect(registrationOn(history, bakery.id, first.from)).toEqual(registered)
  expect(registrationOn(history, bakery.id, first.through)).toEqual(registered)
  expect(registrationOn(history, bakery.id, second.from)).toEqual(unregistered)
  expect(registrationOn(history, bakery.id, '2027-04-02')).toBeUndefined()
})

test('only the Owner can inspect or submit the dated history', async () => {
  const store = await openStore()
  const password = randomUUID()
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: 'owner', role: 'admin', verifier }, { username: 'sam', role: 'cashier', verifier },
  ] })
  onTestFinished(async () => { await app.close(); await store.close() })
  const { bakery } = await setup(store)
  const login = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'sam', password } })
  const headers = { cookie: String(login.headers['set-cookie']).split(';')[0] }
  expect((await app.inject({ method: 'PUT', url, headers, payload: proposal(bakery.id) })).statusCode).toBe(403)
  expect(await store.company.registrations()).toEqual([])
  await store.company.recordRegistration(proposal(bakery.id), 'owner')
  const denied = await app.inject({ url, headers })
  expect(denied.statusCode).toBe(403)
  expect(denied.body).not.toContain(gstin)
})

test('concurrent requests and conflicts retain one authorized registration and one audit', async () => {
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const { bakery } = await setup(store)
  const input = proposal(bakery.id)
  const put = (payload: RegistrationInput) => app.inject({ method: 'PUT', url, payload })
  expect((await put({ ...input, gstin: '29ABCDE1234F1Z5' })).statusCode).toBe(400)
  expect((await put({ ...input, siteId: randomUUID() })).statusCode).toBe(409)
  expect((await app.inject(url)).json()).toEqual([])
  const [first, second] = await Promise.all([put(input), put({ ...input, gstin: gstin.toLowerCase() })])
  expect([first.statusCode, second.statusCode]).toEqual([200, 200])
  const saved = second.json()
  expect(first.json()).toEqual(saved)
  expect(saved).toEqual({ ...input, id: expect.any(String), createdAt: clock().toISOString(), actor: 'fixture-owner' })
  expect(saved.id).not.toBe(input.id)
  expect((await put({ ...input, through: '2028-03-31' })).statusCode).toBe(409)
  await expect(store.company.recordRegistration(input, 'other')).rejects.toMatchObject({ statusCode: 409 })
  expect((await app.inject(url)).json()).toEqual([saved])
  const events = (await store.activity.read({ search: 'Site registration recorded' })).events
  expect(events).toMatchObject([{ actor: saved.actor, links: [input.id, bakery.id, saved.id] }])
  expect(JSON.stringify(events)).not.toContain(gstin)
})

async function raceIntervals(store: Store, siteId: string) {
  const results = await Promise.allSettled([proposal(siteId), proposal(siteId)]
    .map(command => store.company.recordRegistration(command, 'owner')))
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(result => result.status === 'rejected')?.reason).toMatchObject({ statusCode: 409 })
}

test('same-state sites may share a GSTIN across restart without changing stock or receipts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'company-registrations-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const store = await openStore(dir, clock)
  const { bakery, cafe, identity } = await setup(store)
  await stockCoffee(store, 1)
  await payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }] })
  const sales = await store.today()
  const stock = await store.stock.read()
  const input = proposal(cafe.id)
  const saved = await store.company.recordRegistration(input, 'owner')
  await raceIntervals(store, bakery.id)
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  expect(await reopened.company.recordRegistration(input, 'owner')).toEqual(saved)
  const history = await reopened.company.registrations()
  expect(registrationOn(history, bakery.id, input.from)?.gstin).toEqual(saved.gstin)
  expect(registrationOn(history, cafe.id, input.from)).toEqual(saved)
  expect(await reopened.company.read()).toEqual(identity)
  expect(await reopened.today()).toEqual(sales)
  expect(await reopened.stock.read()).toEqual(stock)
  expect((await reopened.activity.read({ search: 'Site registration recorded' })).events).toHaveLength(2)
}, 60_000)
