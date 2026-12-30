import { payReviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { buildSignedInApp as buildApp } from '../../tests/fixture-app'
import { openStore } from './index'

let store: Awaited<ReturnType<typeof openStore>>
let now: Date
const at = (stamp: string) => { now = new Date(stamp + '+05:30') }
const set = (cutoff: string, secondSigner = 'owner') => store.closing.saveSettings({ cutoff, secondSigner })
const view = (previous = false) => store.closing.view(previous)

beforeEach(async () => {
  at('2026-12-14T01:30:00')
  store = await openStore(undefined, () => now)
  await stockCoffee(store)
}, 30_000)
afterEach(async () => {
  vi.unstubAllGlobals()
  await store.close()
})

function coffee(quantity = 1) {
  return payReviewed(store, { operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity }] })
}

async function submit(previous = false) {
  const { day, version, cash } = (await view(previous)).preview
  return store.closing.submit({ day, version, cash, counts: {}, id: randomUUID() }, 'cashier')
}

async function checkReports(day: string, count: number, total: number) {
  const expected = { day, count, total }
  const app = buildApp(store, { baseUrl: 'http://localhost:11434', model: 'default' })
  try {
    vi.stubGlobal('fetch', async () => Response.json({ done: true, message: { content: '{"operation":"sales.today"}' } }))
    const response = await app.inject({ method: 'POST', url: '/api/assistant', payload: { prompt: 'Sales today?' } })
    expect(response.json()).toEqual(expected)
    expect((await app.inject('/api/sales/today')).json()).toMatchObject(expected)
    expect(await store.dashboard.read(true)).toMatchObject({ day, sales: { count, total } })
  } finally { await app.close() }
}

test('changing a cutoff after a signed close keeps the original day and detects its late sale', async () => {
  await set('02:00')
  await coffee()
  const { input } = await submit()
  const signed = await store.closing.sign(input.day, 'owner', input.id)
  const late = await coffee()
  await Promise.all([set('00:00'), set('00:00')])
  await checkReports('2026-12-13', 2, 24000)
  expect(await view()).toMatchObject({
    cutoffEffectiveDay: '2026-12-15', record: signed,
    recount: { cutoff: '02:00', cash: 24000, orders: 2 }, lateSales: [{ number: late.number }],
  })
  at('2026-12-14T02:00:00')
  await coffee(3)
  await checkReports('2026-12-14', 1, 36000)
  expect((await view(true)).recount).toEqual((await store.closing.review(input.day)).recount)
  expect(await store.closing.sign(input.day, 'owner', input.id)).toEqual(signed)
})

test('a first settings edit after a sale preserves midnight, even before any submission', async () => {
  await coffee()
  const original = (await view()).preview
  await set('03:00', '')
  expect(await view()).toMatchObject({ cutoffEffectiveDay: '2026-12-16', preview: original })
  await set('04:00')
  await set('00:00')
  expect((await view()).cutoffEffectiveDay).toBeUndefined()
  await set('02:00')
  await set('02:00', 'supervisor')
  at('2026-12-15T00:00:00')
  expect((await view()).preview).toMatchObject({ day: '2026-12-15', cutoff: '00:00', endCutoff: '02:00', cash: 0 })
  expect((await submit(true)).preview).toMatchObject({ day: '2026-12-14', cash: 12000, secondSigner: 'supervisor' })
})

test('a submitted day with no sales also pins its boundaries', async () => {
  await set('02:00')
  const record = await submit()
  await set('00:00')
  expect(await view()).toMatchObject({ record, cutoffEffectiveDay: '2026-12-15' })
  expect(await store.today()).toMatchObject({ day: record.input.day, count: 0 })
})

test.each([
  ['02:00', '00:00', '2026-12-14', '2026-12-15T00:00:00'],
  ['00:00', '02:00', '2026-12-15', '2026-12-16T02:00:00'],
])('the transition from %s to %s assigns every sale once, including at the exact boundary', async (start, end, day, boundary) => {
  await set(start)
  await coffee()
  await set(end)
  at(day + 'T' + start + ':00')
  const first = await coffee()
  const { input, preview } = await submit()
  expect(preview).toMatchObject({ day, cutoff: start, endCutoff: end, cash: 12000 })
  await set('03:30')
  now = new Date(Date.parse(boundary + '+05:30') - 1)
  const late = await coffee(2)
  expect((await store.today()).sales).toEqual([late, first])
  expect(await store.dashboard.read(true)).toMatchObject({ day, cutoff: end })
  at(boundary)
  const next = await coffee(3)
  expect((await store.today()).sales).toEqual([next])
  const previous = await view(true)
  expect(previous.recount).toMatchObject({ day, cutoff: start, endCutoff: end, cash: 36000, orders: 2 })
  expect(previous.lateSales).toMatchObject([{ number: late.number }])
  expect((await store.closing.review(day)).recount).toEqual(previous.recount)
  await expect(store.closing.sign(day, 'owner', input.id)).rejects.toMatchObject({ statusCode: 409 })
  expect((await view()).preview).toMatchObject({ cutoff: end, endCutoff: '03:30' })
})
