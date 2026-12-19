import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { ProfileInput } from '../shared/profile'
import { buildSignedInApp } from '../tests/fixture-app'
import { buildApp } from './app'
import { openStore } from './store'

const url = '/api/company/profile'
const owner = 'fixture-owner'
const action = 'Company profile updated'
const clock = () => new Date('2026-12-19T09:00Z')
type Store = Awaited<ReturnType<typeof openStore>>

function proposal(companyId: string): ProfileInput {
  const values = { abbreviation: 'EFP', cin: 'U12345MH2021PTC123456' }
  return { id: randomUUID(), companyId, recordId: companyId, section: 'details', revision: 0, values }
}

async function setup(store: Store) {
  const company = await store.company.create({
    id: randomUUID(), companyType: 'private-limited', expected: null, legalName: 'Example Foods Private Limited',
  }, owner)
  return proposal(company.id)
}

async function fixture() {
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const put = (payload: object) => app.inject({ method: 'PUT', url, payload })
  return { store, app, put }
}

test('an empty profile needs a company and one valid approved details record', async () => {
  const { store, app, put } = await fixture()
  const empty = await app.inject(url)
  expect(empty.headers['cache-control']).toBe('no-store')
  expect(empty.json()).toEqual({ company: null, records: [], revision: 0 })
  expect((await put(proposal(randomUUID()))).statusCode).toBe(409)
  const input = await setup(store)
  for (const fields of [
    { recordId: randomUUID() }, { actor: owner }, { values: { cin: 'invalid' } }, { values: { legalName: 'Other' } },
    { revision: -1 }, { section: 'unknown' },
  ]) expect((await put({ ...input, ...fields })).statusCode).toBe(400)
  expect((await store.company.profile()).records).toEqual([])
  expect((await store.activity.read({ search: action })).events).toEqual([])
})

test('repeated approvals create just one revision, with an actor-bound result and a redacted audit', async () => {
  const { store, put } = await fixture()
  const input = await setup(store)
  const settings = await store.settings.read()
  const [first, retry] = await Promise.all([put(input), put(input)])
  expect([first.statusCode, retry.statusCode]).toEqual([200, 200])
  expect(first.json()).toEqual(retry.json())
  expect(first.json()).toMatchObject({ revision: 1, values: input.values, at: clock().toISOString() })
  const changes = [{ values: { abbreviation: 'Other' } }, { revision: 1 }, { companyId: randomUUID() }]
  for (const change of changes) expect((await put({ ...input, ...change })).statusCode).toBe(409)
  await expect(store.company.saveProfile(input, 'another-owner')).rejects.toMatchObject({ statusCode: 409 })
  const { events } = await store.activity.read({ search: action })
  expect(events).toMatchObject([{ actor: owner, details: 'details · revision 1', links: expect.arrayContaining([input.id]) }])
  expect(JSON.stringify(events)).not.toContain(input.values.cin)
  expect(await store.settings.read()).toEqual(settings)
})

test('competing edits from one revision cannot silently overwrite each other', async () => {
  const { store, app, put } = await fixture()
  const input = await setup(store)
  const first = await put(input)
  const edit = (abbreviation: string) => put({ ...input, id: randomUUID(), revision: 1, values: { abbreviation } })
  const attempts = await Promise.all([edit('ALPHA'), edit('BETA')])
  expect(attempts.map(r => r.statusCode).sort()).toEqual([200, 409])
  const accepted = attempts.find(r => r.statusCode === 200)!.json()
  expect((await put(input)).json()).toEqual(first.json())
  expect((await app.inject(url)).json()).toMatchObject({ revision: 2, records: [accepted] })
  expect((await store.activity.read({ search: action })).events).toHaveLength(2)
})

test('anonymous and Barista sessions cannot read or change the private profile', async () => {
  const store = await openStore()
  const password = randomUUID()
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: owner, role: 'admin', verifier }, { username: 'sam', role: 'cashier', verifier },
  ] })
  onTestFinished(async () => { await app.close(); await store.close() })
  const input = await setup(store)
  await store.company.saveProfile(input, owner)
  const auth = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'sam', password } })
  const headers = { cookie: String(auth.headers['set-cookie']).split(';')[0] }
  for (const method of ['GET', 'HEAD', 'PUT'] as const) {
    const request = { method, url, payload: method === 'PUT' ? input : undefined }
    expect((await app.inject(request)).statusCode).toBe(401)
    const denied = await app.inject({ ...request, headers })
    expect(denied.statusCode).toBe(403)
    expect(denied.body).not.toContain(input.values.cin)
  }
  expect((await store.company.profile()).revision).toBe(1)
})
