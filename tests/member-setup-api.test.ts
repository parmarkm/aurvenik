import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test, vi } from 'vitest'
import { buildApp } from '../server/app'
import { practiceMembers } from '../server/practiceMembers'
import { openStore } from '../server/store'
import { memberSetup, type MemberSetup } from '../shared/membership'
import { buildSignedInApp } from './fixture-app'
import { kitchenClock, kitchenOrder, operator } from './hold-cancellation-fixture'
import { owner, search } from './member-fixture'
import { prepareSites } from './sites-fixture'

const url = '/api/checkout/member-setup'

async function setup(mode: MemberSetup['reader']) {
  const remote = vi.fn(async () => undefined)
  const directory = vi.fn(practiceMembers)
  const store = await openStore(undefined, kitchenClock, false, undefined, true, undefined,
    mode === 'unavailable' ? undefined : directory, undefined, mode === 'nuark' ? remote : undefined)
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const password = randomUUID()
  await store.directory.setup({ operationId: randomUUID(), username: operator, password })
  for (const [i, role] of (['chef', 'cashier'] as const).entries()) {
    await store.directory.save({ operationId: randomUUID(), revision: i + 1, username: role,
      active: true, password, role }, operator)
  }
  async function login(username: string) {
    const result = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(result.statusCode).toBe(200)
    return { cookie: String(result.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': result.json().context as string }
  }
  return { store, app, login, remote, directory }
}

async function counter({ app, login }: Awaited<ReturnType<typeof setup>>) {
  const headers = await login('cashier')
  const payload = search({ ...kitchenOrder().basket, items: [] })
  const post = () => app.inject({ method: 'POST', url: '/api/checkout/member', headers, payload })
  async function check(missing: MemberSetup['missing']) {
    const response = await app.inject({ url, headers })
    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toBe('no-store')
    expect(response.json()).toEqual({ missing, reader: 'nuark' })
    if (missing) {
      const blocked = await post()
      expect(blocked.statusCode).toBe(409)
      expect(blocked.json().message).toContain(missing === 'company' ? 'Settings → General' : 'Settings → POS')
    }
  }
  return { check, post }
}

test('OB-03D-S S1 · fresh local diagnosis and private POST agree before and after outlet assignment', async () => {
  const fixture = await setup('nuark')
  const { store, remote, directory } = fixture
  const { check, post } = await counter(fixture)
  await check('company')
  const { company, cafe, bakery } = await prepareSites(store)
  await check('outlet')
  const bind = (revision: number, outletId: string) => store.workforce.save({
    id: randomUUID(), directoryRevision: 3, companyId: company.id, revision,
    change: { kind: 'mapping', mapping: { bakeryId: bakery.id, outletId } },
  }, operator)
  await bind(0, '')
  await check('outlet')
  await bind(1, cafe.id)
  await check(null)
  await check(null)
  expect((await store.activity.read({ search: 'Member access' })).events).toHaveLength(0)
  expect(remote).not.toHaveBeenCalled()
  expect(directory).not.toHaveBeenCalled()
  expect((await post()).json()).toMatchObject({ status: 'unavailable', reason: 'unconfirmed' })
  expect(remote).toHaveBeenCalledOnce()
  expect((await store.today()).count).toBe(0)
}, 90_000)

test('OB-03D-S S1 · private managed counter session, correct role and no setup parameters', async () => {
  const { store, app, login, directory } = await setup('practice')
  expect((await app.inject(url)).statusCode).toBe(401)
  const external = buildSignedInApp(store)
  onTestFinished(() => external.close())
  expect((await external.inject(url)).statusCode).toBe(403)
  const chef = await login('chef')
  expect((await app.inject({ url, headers: chef })).statusCode).toBe(403)
  const headers = await login(operator)
  for (const extra of [{ origin: 'https://example.invalid' }, { 'sec-fetch-site': 'same-site' }, { 'sec-fetch-site': 'cross-site' }]) {
    expect((await app.inject({ url, headers: { ...headers, ...extra } })).statusCode).toBe(403)
  }
  expect((await app.inject({ url, headers: { cookie: headers.cookie } })).statusCode).toBe(403)
  expect((await app.inject({ url: url + '?reader=nuark', headers })).statusCode).toBe(400)
  expect((await app.inject({ url, headers })).json()).toEqual({ missing: 'company', reader: 'practice' })
  expect(directory).not.toHaveBeenCalled()
  await expect(store.readMemberSetup({ ...owner, role: 'cashier' })).rejects.toMatchObject({ statusCode: 403 })
  const read = store.readMemberSetup
  vi.spyOn(store, 'readMemberSetup').mockImplementationOnce(async user => {
    const result = await read(user)
    await app.inject({ method: 'POST', url: '/staff/sign-out', headers })
    return result
  })
  expect((await app.inject({ url, headers })).statusCode).toBe(401)
}, 90_000)

test('OB-03D-S S1 · no configured reader and no additional details in the setup contract', async () => {
  const { app, login } = await setup('unavailable')
  const response = await app.inject({ url, headers: await login(operator) })
  const status = memberSetup.parse(response.json())
  expect(status).toEqual({ missing: 'company', reader: 'unavailable' })
  expect(memberSetup.safeParse({ ...status, outletId: 'CAF' }).success).toBe(false)
}, 90_000)
