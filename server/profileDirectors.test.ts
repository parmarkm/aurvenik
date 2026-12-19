import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { ProfileInput } from '../shared/profile'
import { buildSignedInApp } from '../tests/fixture-app'
import { openStore } from './store'

const url = '/api/company/profile'
const owner = 'fixture-owner'
const terms = { name: 'Asha Rao', designation: 'Director', din: '01234567', from: '2025-01-01', signatory: 'no' }

async function fixture() {
  const store = await openStore()
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const company = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, owner)
  const put = (payload: ProfileInput) => app.inject({ method: 'PUT', url, payload })
  function command(revision: number, values = {}, recordId?: string): ProfileInput {
    const id = randomUUID()
    return { id, companyId: company.id, recordId: recordId ?? id, revision, section: 'directors', values: { ...terms, ...values } }
  }
  return { store, app, put, command }
}

test('director references require a real configured username and a reviewed scope without granting roles', async () => {
  const { app, put, command, store } = await fixture()
  const directory = () => app.inject('/api/staff').then(response => response.json())
  const before = await directory()
  for (const values of [
    { staff: 'unknown' }, { signatory: 'yes' }, { din: 'bad' }, { resigned: terms.from }, { resigned: '2024-12-01' },
  ]) expect((await put(command(0, values))).statusCode).toBe(400)
  expect((await put(command(0, {}, randomUUID()))).statusCode).toBe(400)
  const input = command(0, { staff: owner, signatory: 'yes', scope: 'Supplier contracts' })
  const first = await put(input)
  expect(first.statusCode).toBe(200)
  expect((await put(input)).json()).toEqual(first.json())
  const second = command(1, { name: 'Amit Shah', din: '87654321' })
  expect((await put(second)).statusCode).toBe(200)
  const state = await store.company.profile()
  expect(state.records.map(row => row.values)).toEqual([input.values, second.values])
  expect(await directory()).toEqual(before)
  const { events } = await store.activity.read({ search: 'Company profile updated' })
  expect(events).toHaveLength(2)
  expect(JSON.stringify(events)).not.toContain(terms.din)
})

test('terms cannot overlap or silently switch DIN or start date. A resignation permits reappointment', async () => {
  const { command, store, put } = await fixture()
  const prior = command(0)
  expect((await put(prior)).statusCode).toBe(200)
  for (const values of [{ from: '2025-01-02' }, { din: '87654321' }]) {
    expect((await put(command(1, values, prior.recordId))).statusCode).toBe(409)
  }
  expect((await put(command(1, { from: '2026-01-01' }))).statusCode).toBe(409)
  const resigned = '2026-07-01'
  const ended = command(1, { resigned }, prior.recordId)
  expect((await put(ended)).statusCode).toBe(200)
  expect((await put(command(2, { from: '2026-06-30' }))).statusCode).toBe(409)
  const reappointed = command(2, { from: resigned })
  expect((await put(reappointed)).statusCode).toBe(200)
  expect((await put(command(3, {}, prior.recordId))).statusCode).toBe(409)
  expect((await store.company.profile()).records.map(row => row.values)).toEqual([ended.values, reappointed.values])
})

test('a stored account can be linked without any changes to the directory', async () => {
  const { store, command } = await fixture()
  await store.directory.setup({ username: 'owner', operationId: randomUUID(), password: randomUUID() })
  const staff = { username: 'asha', role: 'cashier' } as const
  const before = await store.directory.save({ ...staff, operationId: randomUUID(), revision: 1,
    active: true, password: randomUUID() }, 'owner')
  const bad = command(0, { staff: 'not-found' })
  await expect(store.company.saveProfile(bad, 'owner')).rejects.toMatchObject({ statusCode: 400 })
  const valid = command(0, { staff: 'asha', signatory: 'yes', scope: 'Supplier contracts' })
  const saved = await store.company.saveProfile(valid, 'owner')
  expect(saved.values.staff).toBe('asha')
  expect(await store.directory.read()).toEqual(before)
  const disabled = await store.directory.save({ ...staff, operationId: randomUUID(), revision: 2, active: false }, 'owner')
  const resigned = command(1, { ...valid.values, resigned: '2026-04-01' }, valid.recordId)
  await expect(store.company.saveProfile(resigned, 'owner')).resolves.toMatchObject({ values: resigned.values })
  const newTerm = command(2, { staff: 'asha', from: '2026-04-02' })
  await expect(store.company.saveProfile(newTerm, 'owner')).rejects.toMatchObject({ statusCode: 400 })
  expect(await store.directory.read()).toEqual(disabled)
})
