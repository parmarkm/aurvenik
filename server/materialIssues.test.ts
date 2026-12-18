import { randomUUID, scryptSync } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { MaterialIssue } from '../shared/materialIssue'
import { staffRoles, type StaffRole } from '../shared/staff'
import { buildApp } from './app'
import { openStore } from './store'

const day = '2026-12-18'
const now = () => new Date('2026-12-18T18:29:59Z')
const flour = { kind: 'ingredient' as const, name: 'Wheat flour' }
const bag = { kind: 'packaging' as const, name: 'Bread bag' }
const url = '/api/materials/issues'
const conflict = { statusCode: 409 }
const task = (revision: string): MaterialIssue => ({
  operationId: randomUUID(), revision, ...flour, quantity: 20, reason: 'Test kitchen',
})

async function fixture() {
  const password = randomUUID()
  const salt = Buffer.alloc(16, 7)
  const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
  const accounts = staffRoles.map(role => ({ username: role, role, verifier }))
  const store = await openStore(undefined, now)
  const app = buildApp(store, undefined, undefined, { secure: false, accounts })
  onTestFinished(async () => { await app.close(); await store.close() })
  await store.materials.receive({ ...flour, operationId: randomUUID(), quantity: 60 }, 'chef')
  async function login(username: StaffRole) {
    const session = await app.inject({ method: 'POST', url: '/staff/sign-in', payload: { username, password } })
    expect(session.statusCode).toBe(200)
    const cookie = String(session.headers['set-cookie']).split(';')[0]
    const headers = { cookie, 'x-aurvenik-session': session.json().context, 'sec-fetch-mode': 'cors' }
    return (payload: object) => app.inject({ url, headers, method: 'PUT', payload })
  }
  return { app, store, login }
}

test('only production accounts can issue material with a reason, using their authenticated identity', async () => {
  const { app, store, login } = await fixture()
  const input = task((await store.inventory.read()).revision)
  expect((await app.inject({ url, method: 'PUT', payload: input })).statusCode).toBe(401)
  for (const role of ['cashier', 'cafe', 'dispatch-helper', 'receiving-helper'] as const) {
    const send = await login(role)
    expect((await send(input)).statusCode).toBe(403)
  }
  const send = await login('chef')
  for (const change of [{ actor: 'owner' }, { reason: ' ' }, { quantity: 0 }, { quantity: 0.1 }, { batch: 9 }]) {
    expect((await send({ ...input, ...change })).statusCode).toBe(400)
  }
  expect((await send({ ...input, quantity: 61 })).statusCode).toBe(409)
  const [first, retry] = await Promise.all([send(input), send(input)])
  expect(first.statusCode).toBe(200)
  expect(first.json()).toEqual({ ...flour, type: 'use', quantity: -20, issueId: input.operationId,
    actor: 'chef', at: now().toISOString(), reason: 'Test kitchen' })
  expect(retry.json()).toEqual(first.json())
  expect((await send({ ...input, reason: 'Samples' })).statusCode).toBe(409)
  await checkOtherOperators({ store, login }, input)
  expect((await send(input)).json()).toEqual(first.json())
}, 30_000)

async function checkOtherOperators({ login, store }: Omit<Awaited<ReturnType<typeof fixture>>, 'app'>, prior: MaterialIssue) {
  for (const role of ['executive-chef', 'admin'] as const) {
    const send = await login(role)
    expect((await send(prior)).statusCode).toBe(409)
    const input = task((await store.inventory.read()).revision)
    expect((await send(input)).json()).toMatchObject({ actor: role, issueId: input.operationId })
  }
  expect((await store.inventory.read()).balances[0]).toMatchObject({ received: 60, used: 60, available: 0 })
  expect((await store.today()).count).toBe(0)
  const { events } = await store.activity.read({ search: prior.operationId })
  expect(events).toMatchObject([{ actor: 'chef' }])
}

async function lots() {
  let current = now()
  const store = await openStore(undefined, () => current)
  onTestFinished(() => store.close())
  const line = { code: 'PKG-0001', amount: 300, tax: 0 }
  const bill = await store.materialBills.receive({
    operationId: randomUUID(), supplier: 'Packers', invoiceDate: day, invoiceNumber: 'PK/01',
    lines: [
      { ...line, lot: 'A', quantity: 6 },
      { ...line, lot: 'B', quantity: 4, expiry: '2026-12-19' },
      { ...line, lot: 'C', quantity: 3, expiry: day },
    ],
  }, 'chef')
  const { revision } = await store.inventory.read()
  const [later, sooner] = bill.lines
  await store.inventory.save({
    operationId: randomUUID(), action: 'dispose', ...bag, receiptId: sooner.receiptId, revision,
    quantity: 2, reason: 'Torn bags',
  }, 'chef')
  const before = await store.inventory.read()
  current = new Date('2026-12-18T18:30:00Z')
  return { store, sooner, later, before }
}

test('issues use the earliest unexpired lot, respect holds and reject competing uses of the last stock', async () => {
  const { store, sooner, later, before } = await lots()
  const save = (input: MaterialIssue) => store.materialIssues.save(input, 'chef')
  const current = await store.inventory.read()
  const input = { ...task(current.revision), ...bag, quantity: 5 }
  await expect(save({ ...input, revision: before.revision })).rejects.toMatchObject(conflict)
  await expect(save({ ...input, quantity: 9 })).rejects.toThrow('Expired or held')
  expect(await store.inventory.read()).toEqual(current)
  const issued = await save(input)
  expect(issued.picks).toEqual([
    { receiptId: sooner.receiptId, quantity: 2 }, { receiptId: later.receiptId, quantity: 3 },
  ])
  const { revision } = await store.inventory.read()
  const takeLast = () => save({ ...task(revision), ...bag, quantity: 3 })
  const results = await Promise.allSettled([takeLast(), takeLast()])
  expect(results.filter(row => row.status === 'fulfilled')).toHaveLength(1)
  expect(await save(input)).toEqual(issued)
  const { balances, lots: remaining } = await store.inventory.read()
  expect(balances[0]).toMatchObject({ used: 8, pending: 2, expired: 3, onHand: 5, available: 0 })
  expect(remaining).toMatchObject([{ remaining: 3 }, { remaining: 2 }, { remaining: 0 }])
}, 30_000)
