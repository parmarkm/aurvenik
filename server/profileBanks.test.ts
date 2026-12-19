import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { ProfileInput } from '../shared/profile'
import { buildSignedInApp } from '../tests/fixture-app'
import { openStore } from './store'

const url = '/api/company/profile'
const sample = {
  bank: 'Example Bank', branch: 'Central', holder: 'Example Foods Private Limited', number: '001234569012',
  ifsc: 'TEST0001234', accountType: 'Current', collection: 'no', payment: 'no', upi: 'example@bank',
}

async function fixture() {
  const store = await openStore()
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const { id: companyId } = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: sample.holder,
  }, 'fixture-owner')
  const put = (payload: ProfileInput) => app.inject({ method: 'PUT', url, payload })
  function command(revision: number, values = {}, recordId?: string): ProfileInput {
    const id = randomUUID()
    return { id, companyId, recordId: recordId ?? id, revision, section: 'banks', values: { ...sample, ...values } }
  }
  return { app, store, put, command }
}

test('each use has its own default and changing it requires releasing the previous one first', async () => {
  const { store, put, command } = await fixture()
  const collect = command(0, { collection: 'yes' })
  const pay = command(1, { number: '987654321001', payment: 'yes' })
  expect((await put(collect)).statusCode).toBe(200)
  expect((await put(pay)).statusCode).toBe(200)
  for (const use of ['collection', 'payment']) {
    const denied = await put(command(2, { number: '009876543210', [use]: 'yes' }))
    expect(denied.statusCode).toBe(400)
    expect(denied.json().message).toContain('Clear the previous ' + use + ' default')
  }
  const next = { ...pay.values, collection: 'yes' }
  expect((await put(command(2, next, pay.recordId))).statusCode).toBe(400)
  expect((await put(command(2, {}, collect.recordId))).statusCode).toBe(200)
  expect((await put(command(3, next, pay.recordId))).statusCode).toBe(200)
  expect((await store.company.profile()).records.map(row => row.values)).toEqual([sample, next])
})

test('a bank reference cannot be duplicated, redirected on edit, or saved with credentials', async () => {
  const { store, put, command } = await fixture()
  const input = command(0)
  expect((await put(input)).statusCode).toBe(200)
  for (const changes of [{ ifsc: 'test0001234' }, { ifsc: 'bad' }, { number: '!' }, { password: 'forbidden' }]) {
    expect((await put(command(1, changes))).statusCode).toBe(400)
  }
  for (const changes of [{ number: '002345670121' }, { ifsc: 'TEST0000001' }]) {
    expect((await put(command(1, changes, input.recordId))).statusCode).toBe(400)
  }
  expect((await store.company.profile()).revision).toBe(1)
})

test('retrying a bank approval creates one audit with no account details or public changes', async () => {
  const { store, put, app, command } = await fixture()
  const before = (await app.inject('/api/settings')).json()
  const input = command(0)
  const [first, retry] = await Promise.all([put(input), put(input)])
  expect(first.statusCode).toBe(200)
  expect(first.json()).toEqual(retry.json())
  expect((await app.inject('/api/settings')).json()).toEqual(before)
  const { events } = await store.activity.read({ search: input.id })
  expect(events).toMatchObject([{ actor: 'fixture-owner', details: 'banks · revision 1' }])
  for (const privateValue of [sample.number, sample.upi, sample.holder, sample.ifsc]) {
    expect(JSON.stringify([events, before])).not.toContain(privateValue)
  }
})
