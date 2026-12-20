import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { expect, onTestFinished, test } from 'vitest'
import type { SupplyInput } from '../shared/supply'
import type { WorkforceInput } from '../shared/workforce'
import { prepareSites } from '../tests/sites-fixture'
import { buildApp } from './app'
import { openStore } from './store'

const owner = 'fixture-owner'
const url = '/api/materials/supply'
const evidence = {
  name: 'private.png', type: 'image/png',
  data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
}

function delivery(siteId: string, reference: string): SupplyInput {
  return {
    operationId: randomUUID(), revision: 0, siteId, evidence,
    change: {
      action: 'delivery', supplier: 'Sample Mill', reference, date: '2026-12-20', lot: reference,
      code: 'ING-0001', accepted: 10_000_000, damaged: 0,
    },
  }
}

async function login(app: ReturnType<typeof buildApp>, username: string, password: string) {
  const session = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
  expect(session.statusCode).toBe(200)
  const headers = { cookie: String(session.headers['set-cookie']).split(';')[0], 'x-aurvenik-session': session.json().context }
  return {
    read: () => app.inject({ url, headers }),
    file: (id: string) => app.inject({ url: url + '/' + id + '/file', headers }),
    save: (payload: object) => app.inject({ method: 'PUT', url, headers, payload }),
    workforce: (payload: WorkforceInput) => app.inject({ method: 'PUT', url: '/api/staff/employees', headers, payload }),
    ask: (prompt: string) => app.inject({ method: 'POST', url: '/api/assistant', headers, payload: { prompt } }),
  }
}

async function practice() {
  const store = await openStore(undefined, () => new Date('2026-12-20T10:00:00Z'))
  const app = buildApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const password = randomUUID()
  await store.directory.setup({ operationId: randomUUID(), username: owner, password })
  for (const [username, role, revision] of [['lead', 'chef', 1], ['barista', 'cashier', 2]] as const) {
    await store.directory.save({ username, role, revision, password, active: true, operationId: randomUUID() }, owner)
  }
  const { company, bakery, cafe } = await prepareSites(store)
  const enter = (username: string) => login(app, username, password)
  const admin = await enter(owner)
  const stamp = { companyId: company.id, directoryRevision: 3 }
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  await store.workforce.save({ ...stamp, revision: 0, id: randomUUID(), change: { kind: 'mapping', mapping } }, owner)
  const link = (username: string, revision: number, grant = false) => admin.workforce({
    ...stamp, revision, id: randomUUID(), change: { kind: 'employee', employee: {
      code: username.toUpperCase(), username, name: 'Sample Employee', job: 'Team member', active: true,
      duties: grant ? ['materialReceipt'] : [],
    } },
  })
  return { app, store, admin, enter, link, bakery: delivery(bakery.id, 'DN-1'), cafe: delivery(cafe.id, 'PRIVATE-DN') }
}

test('PUR-02,08 stock and documents follow the same site boundary as local prompts', async () => {
  const { admin, enter, link, bakery, cafe } = await practice()
  expect((await admin.save(cafe)).statusCode).toBe(200)
  expect((await admin.ask('Show site stock at CAF')).json()).toEqual({ task: 'inventory' })
  expect((await admin.file(cafe.operationId)).json()).toEqual(evidence)
  const legacy = await enter('lead')
  expect((await legacy.ask('Show site stock at BAK')).statusCode).toBe(200)
  expect((await legacy.ask('Show site stock at CAF')).statusCode).toBe(403)
  expect((await link('lead', 1, true)).statusCode).toBe(200)
  expect((await legacy.read()).statusCode).toBe(401)
  const chef = await enter('lead')
  expect((await chef.ask('Receive 10 kg of ING-0001 delivery DN-1 at BAK')).json()).toEqual({ task: 'inventory' })
  expect((await chef.ask('Show delivery evidence PRIVATE-DN at CAF')).statusCode).toBe(403)
  expect((await chef.save(cafe)).statusCode).toBe(403)
  expect((await chef.file(cafe.operationId)).statusCode).toBe(403)
  expect((await chef.file(randomUUID())).statusCode).toBe(403)
  expect((await chef.save(bakery)).json()).toMatchObject({ actor: 'lead', revision: 1 })
  const book = await chef.read()
  expect(book.json()).toMatchObject({ sites: [{ code: 'BAK' }], entries: [{ operationId: bakery.operationId }] })
  expect(book.body).not.toContain('PRIVATE-DN')
  expect(book.body).not.toContain(evidence.data)
  const file = await chef.file(bakery.operationId)
  expect(file.headers['cache-control']).toContain('no-store')
  expect(file.json()).toEqual(evidence)
}, 30_000)

test('PUR-08 the counter and a receiver with a withdrawn duty cannot access private files or approvals', async () => {
  const { app, store, admin, enter, link, bakery } = await practice()
  expect((await app.inject(url)).statusCode).toBe(401)
  expect((await app.inject(url + '/' + bakery.operationId + '/file')).statusCode).toBe(401)
  expect((await admin.save(bakery)).statusCode).toBe(200)
  expect((await link('lead', 1, true)).statusCode).toBe(200)
  const before = await enter('lead')
  expect((await link('lead', 2)).statusCode).toBe(200)
  expect((await before.file(bakery.operationId)).statusCode).toBe(401)
  expect((await link('barista', 3)).statusCode).toBe(200)
  for (const username of ['lead', 'barista']) {
    const member = await enter(username)
    expect((await member.read()).statusCode).toBe(403)
    expect((await member.file(bakery.operationId)).statusCode).toBe(403)
    expect((await member.save(bakery)).statusCode).toBe(403)
    expect((await member.ask('Show delivery evidence DN-1 at BAK')).statusCode).toBe(403)
    const { events } = await store.activity.read({ search: 'by ' + username })
    const denials = events.filter(row => row.action === 'Access denied')
    expect(denials).toHaveLength(4)
    expect(JSON.stringify(denials)).toContain(url + '/:id/file')
    expect(JSON.stringify(denials)).not.toMatch(/private\.png|DN-1|iVBOR/)
    expect(JSON.stringify(denials)).not.toContain(bakery.operationId)
  }
}, 30_000)

test('PUR-04,08 invalid originals leave no receipt and larger PDF uploads are confined to supply', async () => {
  const { admin, bakery } = await practice()
  const data = await readFile('docs/10-modules/09-purchasing/examples/invoice.pdf', 'base64')
  const pdf = { name: 'invoice.pdf', type: 'application/pdf', data }
  for (const invalid of [
    { ...evidence, data: 'broken' }, { ...evidence, type: 'image/jpeg' }, { ...evidence, data: data },
    { ...pdf, name: 'scan.html' }, { ...pdf, name: '../private.pdf' }, { ...pdf, type: 'text/html' }, { ...pdf, data: data.slice(0, 160) },
    { ...pdf, data: Buffer.alloc(4 * 1024 * 1024 + 1).toString('base64') },
  ]) {
    expect((await admin.save({ ...bakery, evidence: invalid })).statusCode).toBe(400)
  }
  expect((await admin.file('invalid')).statusCode).toBe(400)
  expect((await admin.read()).json().entries).toEqual([])
  expect((await admin.ask(data)).statusCode).toBe(413)
  expect((await admin.save({ ...bakery, evidence: pdf })).statusCode).toBe(200)
  expect((await admin.file(bakery.operationId)).json()).toEqual(pdf)
}, 30_000)
