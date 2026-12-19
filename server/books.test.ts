import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { BookInput } from '../shared/books'
import { buildSignedInApp } from '../tests/fixture-app'
import { buildApp } from './app'
import { openStore } from './store'

const url = '/api/company/books'
const owner = 'fixture-owner'
const action = 'Company books updated'
const clock = () => new Date('2026-12-19T09:00Z')
const bank = { kind: 'account', code: '1100', name: 'Bank', category: 'asset' } as const
const capital = { kind: 'account', code: '3000', name: 'Capital', category: 'equity' } as const
type Store = Awaited<ReturnType<typeof openStore>>

async function setup(store: Store): Promise<BookInput> {
  const company = await store.company.create({
    id: randomUUID(), companyType: 'private-limited', expected: null, legalName: 'Example Foods Private Limited',
  }, owner)
  return { id: randomUUID(), companyId: company.id, revision: 0, change: bank }
}

async function fixture() {
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const put = (payload: object) => app.inject({ method: 'PUT', url, payload })
  return { store, app, put }
}

test('ACC-001 rejects missing or mismatched company, malformed accounts and client-supplied audit data', async () => {
  const { store, app, put } = await fixture()
  const empty = await app.inject(url)
  expect(empty.headers['cache-control']).toBe('no-store')
  expect(empty.json()).toEqual({ company: null, entries: [], revision: 0 })
  const unknown = { id: randomUUID(), companyId: randomUUID(), revision: 0, change: bank }
  expect((await put(unknown)).statusCode).toBe(409)
  const input = await setup(store)
  expect((await put(unknown)).statusCode).toBe(409)
  for (const change of [{ actor: owner }, { at: clock().toISOString() }, { revision: -1 },
    { change: { ...bank, code: '' } }, { change: { ...bank, category: 'cash' } }, { change: { ...bank, debit: 1 } }]) {
    expect((await put({ ...input, ...change })).statusCode).toBe(400)
  }
  expect((await store.company.books()).entries).toEqual([])
  expect((await store.activity.read({ search: action })).events).toEqual([])
})

test('ACC-001 concurrent approval returns one private entry and one redacted event bound to the operator', async () => {
  const { store, app, put } = await fixture()
  const input = await setup(store)
  const [first, retry] = await Promise.all([put(input), put(input)])
  const entry = { ...input, actor: owner, at: clock().toISOString(), revision: 1 }
  expect(first.json()).toEqual(entry)
  expect(retry.json()).toEqual(entry)
  expect((await app.inject(url)).json()).toMatchObject({ revision: 1, entries: [entry] })
  for (const fields of [{ companyId: randomUUID() }, { revision: 1 }, { change: capital }]) {
    expect((await put({ ...input, ...fields })).statusCode).toBe(409)
  }
  await expect(store.company.saveBook(input, 'other-owner')).rejects.toMatchObject({ statusCode: 409 })
  const { events } = await store.activity.read({ search: action })
  expect(events).toMatchObject([{ actor: owner, details: 'account · entry 1', links: [input.id, input.companyId] }])
  expect(JSON.stringify(events)).not.toContain(bank.name)
})

test('ACC-001 stale approvals and duplicate codes fail while a lost response can still be replayed', async () => {
  const { store, put } = await fixture()
  const input = await setup(store)
  const settings = await store.settings.read()
  const profile = await store.company.profile()
  const first = await put(input)
  const second = { ...input, id: randomUUID(), change: capital }
  expect((await put(second)).statusCode).toBe(409)
  expect((await put({ ...second, revision: 1 })).statusCode).toBe(200)
  for (const change of [{ ...bank, name: 'Other' }, { ...bank, code: '1101', name: 'BANK' }]) {
    expect((await put({ ...input, id: randomUUID(), revision: 2, change })).statusCode).toBe(400)
  }
  expect((await put(input)).json()).toEqual(first.json())
  expect((await store.company.books()).entries.map(row => row.change)).toEqual([bank, capital])
  expect((await store.activity.read({ search: action })).events).toHaveLength(2)
  expect(await store.settings.read()).toEqual(settings)
  expect(await store.company.profile()).toEqual(profile)
})

test('ACC-001 blocks anonymous and Executive Chef reads and writes, including approval replay', async () => {
  const store = await openStore()
  const password = randomUUID()
  const salt = Buffer.alloc(16)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const app = buildApp(store, undefined, undefined, { secure: false, accounts: [
    { username: owner, role: 'admin', verifier }, { username: 'sam', role: 'executive-chef', verifier },
  ] })
  onTestFinished(async () => { await app.close(); await store.close() })
  const input = await setup(store)
  await store.company.saveBook(input, owner)
  const auth = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username: 'sam', password } })
  const headers = { cookie: String(auth.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': auth.json().context }
  for (const method of ['GET', 'HEAD', 'PUT'] as const) {
    const request = { method, url, payload: method === 'PUT' ? input : undefined }
    expect((await app.inject(request)).statusCode).toBe(401)
    const denied = await app.inject({ ...request, headers })
    expect(denied.statusCode).toBe(403)
    expect(denied.body).not.toContain(bank.name)
  }
  expect((await store.company.books()).revision).toBe(1)
})
