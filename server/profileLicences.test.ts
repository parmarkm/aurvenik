import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { ProfileInput } from '../shared/profile'
import { defaultSettings } from '../shared/settings'
import { buildSignedInApp } from '../tests/fixture-app'
import { openStore } from './store'

const url = '/api/company/profile'
const owner = 'fixture-owner'
const sample = { kind: 'FSSAI', number: '12345678901234' }

async function fixture() {
  const store = await openStore()
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const { id: companyId } = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, owner)
  await store.company.linkBrand({ id: randomUUID(), companyId, name: defaultSettings.general.businessName }, owner)
  const site = (code: string) => store.company.addSite({
    id: randomUUID(), companyId, stateCode: '27', code, location: code, activities: [code === 'BAK' ? 'bakery' : 'cafe'],
  }, owner)
  const put = (payload: ProfileInput) => app.inject({ method: 'PUT', url, payload })
  function command(revision: number, values = {}, recordId?: string): ProfileInput {
    const id = randomUUID()
    return { id, companyId, recordId: recordId ?? id, revision, section: 'licences', values: { ...sample, ...values } }
  }
  return { store, put, command, bakery: await site('BAK'), cafe: await site('CAF') }
}

test('licences belong to the company or its sites and leave separate GST review dates unchanged', async () => {
  const { put, command, store, bakery, cafe } = await fixture()
  const siteId = bakery.id
  const period = await store.company.recordRegistration({
    id: randomUUID(), siteId, status: 'registered', gstin: '27ABCDE1234F1Z5', from: '2025-01-01', through: '2025-12-31',
  }, owner)
  for (const values of [{ siteId: randomUUID() }, { number: '123' }, { from: '2026-04-02', through: '2026-04-01' }]) {
    expect((await put(command(0, values))).statusCode).toBe(400)
  }
  const input = command(0, { siteId })
  const first = await put(input)
  expect(first.statusCode).toBe(200)
  expect((await put(input)).json()).toEqual(first.json())
  expect((await put(command(1, { siteId, through: '2026-12-31' }))).statusCode).toBe(409)
  const renewal = command(1, { siteId, through: '2026-12-31' }, input.recordId)
  expect((await put(renewal)).statusCode).toBe(200)
  expect((await put(command(2, { siteId: cafe.id }))).statusCode).toBe(200)
  expect((await put(command(3))).statusCode).toBe(200)
  expect((await store.company.profile()).records.map(row => row.values)).toEqual([
    renewal.values, { ...sample, siteId: cafe.id }, sample,
  ])
  expect(await store.company.registrations()).toEqual([period])
})

test('custom registrations compare both the identifier and the named type, including on edit', async () => {
  const { put, command, store } = await fixture()
  const one = { kind: 'Other', number: 'ABC-01', other: 'Building permit' }
  const two = command(1, { ...one, other: 'Fire permit' })
  expect((await put(command(0, one))).statusCode).toBe(200)
  expect((await put(command(1, { ...one, number: 'abc-01', other: 'BUILDING   PERMIT' }))).statusCode).toBe(409)
  expect((await put(two)).statusCode).toBe(200)
  expect((await put(command(2, one, two.recordId))).statusCode).toBe(409)
  expect((await store.company.profile()).revision).toBe(2)
  const { events } = await store.activity.read({ search: 'Company profile updated' })
  expect(events).toHaveLength(2)
  expect(JSON.stringify(events)).not.toContain(one.number)
})
