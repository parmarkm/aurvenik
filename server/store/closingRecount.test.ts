import { payReviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import type { ClosingInput, ClosingPreview } from '../../shared/closing'
import { receiveBreadIngredients } from '../../tests/bakery-store'
import { openStore } from './index'

let store: Awaited<ReturnType<typeof openStore>>
let now: Date
const conflict = { statusCode: 409 }

beforeEach(async () => {
  now = new Date('2026-12-14T01:30:00+05:30')
  store = await openStore(undefined, () => now)
  await stockCoffee(store)
  await store.closing.saveSettings({ cutoff: '02:00', secondSigner: 'owner' })
}, 30_000)
afterEach(async () => { await store.close() })

function coffee() {
  const items = [{ productId: 'coffee', quantity: 1 }]
  return payReviewed(store, { operationId: randomUUID(), service: 'Takeaway', items })
}

function entry({ day, cash, version }: ClosingPreview, replaces?: string): ClosingInput {
  return { day, id: randomUUID(), cash, counts: {}, version, ...(replaces && { replaces }) }
}

function submit(input: ClosingInput) {
  return store.closing.submit(input, 'cashier')
}

function sign({ day, id }: ClosingInput) {
  return store.closing.sign(day, 'owner', id)
}

test('a sale in the same instant as submission requires a new review tied to the new submission', async () => {
  await coffee()
  const original = await submit(entry((await store.closing.view(false)).preview))
  const { number, createdAt, total } = await coffee()
  await expect(sign(original.input)).rejects.toMatchObject(conflict)
  const view = await store.closing.view(false)
  expect(view.record).toEqual(original)
  expect(view.preview).toEqual(original.preview)
  expect(view.recount).toMatchObject({ cash: 24000, orders: 2 })
  expect(view.lateSales).toMatchObject([{ number, createdAt, total }])

  const correction = entry(view.recount!, original.input.id)
  const [saved, retry] = await Promise.all([submit(correction), submit(correction)])
  expect(retry).toEqual(saved)
  expect(saved).toMatchObject({ lateSales: [{ number, createdAt, total }] })
  await expect(sign(original.input)).rejects.toMatchObject(conflict)
  await expect(sign({ ...correction, id: randomUUID() })).rejects.toMatchObject(conflict)
  expect(await store.closing.saved(correction.day)).toEqual(saved)
  expect(await submit(original.input)).toEqual(original)
  const [signed, repeated] = await Promise.all([sign(correction), sign(correction)])
  expect(repeated).toEqual(signed)
  expect(signed.signature?.by).toBe('owner')
  expect(await store.closing.view(false)).toMatchObject({ record: signed, history: [original] })
})

test('successive late sales preserve each signed close and retries cannot sign a later recount', async () => {
  const initial = entry((await store.closing.view(false)).preview)
  await submit(initial)
  const first = await sign(initial)
  await coffee()
  const second = entry((await store.closing.view(false)).recount!, initial.id)
  await submit(second)
  const signed = await sign(second)
  const { number } = await coffee()
  const pending = await store.closing.view(false)
  expect(pending.lateSales).toMatchObject([{ number }])
  const third = entry(pending.recount!, second.id)
  const current = await submit(third)
  expect(await sign(initial)).toEqual(first)
  expect(await sign(second)).toEqual(signed)
  await expect(store.closing.sign(initial.day, 'cashier', initial.id)).rejects.toMatchObject({ statusCode: 403 })
  const view = await store.closing.view(false)
  expect(view.history).toEqual([first, signed])
  expect(view.record).toEqual(current)
  expect(view.record?.signature).toBeUndefined()
  expect(view.recount).toBeUndefined()
})

test('only a fresh recount of the current submission can replace a close with changed sales', async () => {
  const original = entry((await store.closing.view(false)).preview)
  await expect(submit({ ...original, replaces: randomUUID() })).rejects.toMatchObject(conflict)
  await submit(original)
  await expect(submit({ ...original, id: randomUUID(), replaces: original.id })).rejects.toMatchObject(conflict)
  await coffee()
  const stale = entry((await store.closing.view(false)).recount!, original.id)
  await coffee()
  await expect(submit(stale)).rejects.toMatchObject(conflict)
  const current = entry((await store.closing.view(false)).recount!, original.id)
  await expect(submit({ ...current, replaces: undefined })).rejects.toMatchObject(conflict)
  await expect(submit({ ...current, replaces: randomUUID() })).rejects.toMatchObject(conflict)
  await expect(submit({ ...current, id: original.id })).rejects.toMatchObject(conflict)
  await expect(store.closing.submit(current, 'owner')).rejects.toMatchObject(conflict)
  const saved = await submit(current)
  await expect(submit({ ...current, cash: 0 })).rejects.toMatchObject(conflict)
  await expect(submit({ ...current, id: randomUUID() })).rejects.toMatchObject(conflict)
  expect(await store.closing.saved(original.day)).toEqual(saved)
})

test('recounts use the original trading window after settings change and exclude the next day', async () => {
  await coffee()
  const original = entry((await store.closing.view(false)).preview)
  expect(original.day).toBe('2026-12-13')
  await submit(original)
  await store.closing.saveSettings({ cutoff: '00:00', secondSigner: 'supervisor' })
  now = new Date('2026-12-14T01:59:59+05:30')
  const late = await coffee()
  now = new Date('2026-12-14T02:00:00+05:30')
  await coffee()
  await expect(sign(original)).rejects.toMatchObject(conflict)
  const previous = await store.closing.view(true)
  expect(previous.recount).toMatchObject({ day: original.day, cutoff: '02:00', secondSigner: 'supervisor', cash: 24000, orders: 2 })
  expect(previous.lateSales).toMatchObject([{ number: late.number }])
  expect((await store.closing.review(original.day))?.recount).toEqual(previous.recount)
  const correction = entry(previous.recount!, original.id)
  await submit(correction)
  await coffee()
  await expect(sign(correction)).rejects.toMatchObject({ statusCode: 403 })
  const signed = await store.closing.sign(correction.day, 'supervisor', correction.id)
  expect(signed.signature?.by).toBe('supervisor')
  expect((await store.closing.view(true)).recount).toBeUndefined()
})

async function receiveLoaves() {
  await receiveBreadIngredients(store)
  const { number } = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: '2026-12-14', days: 7,
  })
  await store.batches.complete(number, 10)
  await store.batches.dispatch(number, { operationId: randomUUID(), quantity: 7 })
  await store.batches.receive(number, { operationId: randomUUID(), quantity: 7 })
  return number
}

test('a late tracked sale requires fresh physical counts and the original counts remain on file', async () => {
  const batch = await receiveLoaves()
  const original = entry((await store.closing.view(false)).preview)
  const saved = await submit({ ...original, counts: { [batch]: { bakery: 3, outlet: 7 } } })
  const items = [{ productId: 'bread', quantity: 5 }]
  const operationId = randomUUID()
  await store.stock.reserve({ orderId: operationId, command: randomUUID(), items })
  await store.checkout({ operationId, service: 'Dine in', items })
  const { recount } = await store.closing.view(false)
  expect(recount).toMatchObject({ cash: 30000, stock: [{ batch, bakery: 3, outlet: 2, sold: 5 }] })
  const correction = entry(recount!, original.id)
  await expect(submit(correction)).rejects.toMatchObject({ statusCode: 400 })
  const counted = await submit({ ...correction, counts: { [batch]: { bakery: 3, outlet: 2 } } })
  expect(await store.closing.view(false)).toMatchObject({ record: counted, history: [saved] })
})
