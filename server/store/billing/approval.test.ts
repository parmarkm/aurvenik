import { payReviewed, stockLatte } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { receiveBreadIngredients } from '../../../tests/bakery-store'
import type { BillApproval, BillChange } from '../../../shared/billing'
import { suggestedCodes } from '../../../shared/billingJournal'
import { billingClock, billingOwner, setupBilling, walkIn, wholesale } from '../../../tests/billingFixture'
import { withSessionCheck } from '../../operator'
import { openStore } from '../index'

const stale = { statusCode: 409 }
const denied = { statusCode: 403 }

async function practice() {
  let now = billingClock()
  const store = await openStore(undefined, () => now, true)
  onTestFinished(() => store.close())
  await store.directory.setup({ operationId: randomUUID(), password: randomUUID(), username: billingOwner.username })
  const advance = (day: number) => { now = new Date(billingClock().getTime() + 86_400_000 * day) }
  return { store, advance, ...await setupBilling(store) }
}

type Exercise = Awaited<ReturnType<typeof practice>>

async function release({ store, save }: Exercise, command: BillChange) {
  const first = await save(command)
  expect((await store.stock.read()).bread.outlet).toBe(0)
  await expect(save(command)).rejects.toThrow()
  await save({ kind: 'cancel', original: first.id, reason: 'Buyer withdrew' })
  expect((await store.stock.read()).bread.outlet).toBe(12)
  await expect(save({ kind: 'fulfil', original: first.id })).rejects.toThrow(/closed/)
}

test('SAL-01/07/08 · reserve, revise terms, cancel or fulfil exactly once against frozen terms', async () => {
  const exercise = await practice()
  const { store, owner, cafe, advance, save, proposal, read } = exercise
  const readyAt = '2026-12-22T08:00:00Z'
  const order = wholesale(cafe.id, 12)
  const command = { kind: 'preorder', order, readyAt } as const
  const before = await store.books.books()
  await release(exercise, command)
  const reserved = await save(command)
  const policy = { mapping: suggestedCodes, terms: { days: 30, advance: 'booking' as const } }
  await save({ kind: 'setup', policy })
  expect(await store.books.books()).toEqual(before)
  expect((await store.today()).count).toBe(0)
  advance(1)
  const close = await proposal({ kind: 'fulfil', original: reserved.id })
  const cancel = await proposal({ kind: 'cancel', original: reserved.id, reason: 'No longer needed' })
  const issue = () => store.billing.save(close, owner)
  const approved = await issue()
  expect(await issue()).toEqual(approved)
  expect(approved.document).toMatchObject({ due: '2027-01-05', terms: { days: 14, advance: 'none' } })
  await expect(store.billing.save(cancel, owner)).rejects.toMatchObject(stale)
  expect((await read()).rows.filter(row => row.open)).toHaveLength(0)
})

test('SAL-07/08 · no booking beyond expiry, no issue after expiry, no stale receipt after IST date change', async () => {
  const { store, cafe, advance, read, save } = await practice()
  const sale = await payReviewed(store, {
    operationId: randomUUID(), service: 'Dine in', items: [{ productId: 'coffee', quantity: 1 }],
  }, billingOwner.username)
  const booking = { kind: 'preorder', order: wholesale(cafe.id) } as const
  await expect(save({ ...booking, readyAt: '2027-01-02T09:00:00Z' })).rejects.toThrow()
  const reserved = await save({ ...booking, readyAt: '2026-12-22T09:00:00Z' })
  advance(10)
  await expect(read(sale.number)).rejects.toThrow(/today/)
  await expect(save({ kind: 'fulfil', original: reserved.id })).rejects.toThrow()
  expect((await read()).rows.at(-1)).toMatchObject({ open: true })
  await save({ kind: 'cancel', original: reserved.id, reason: 'Expired' })
  expect((await read()).rows.at(-1)).toMatchObject({ kind: 'cancel' })
})

async function disallow(store: Exercise['store'], owner: typeof billingOwner, input: BillApproval) {
  const { proof, ...draft } = input
  expect(proof).toHaveLength(64)
  for (const other of [{ ...owner, username: 'other' }, { ...owner, role: 'cashier' as const }]) {
    await expect(store.billing.read(other)).rejects.toMatchObject(denied)
    await expect(store.billing.preview(draft, other)).rejects.toMatchObject(denied)
    await expect(store.billing.save(input, other)).rejects.toMatchObject(denied)
    await expect(store.billing.document(input.id, other)).rejects.toMatchObject(denied)
  }
}

test('SAL-10 · reject stale, altered and unauthorized approvals. Session loss rolls back all effects', async () => {
  const { store, owner, cafe, proposal, read, save } = await practice()
  await stockLatte(store)
  const input = await proposal({ kind: 'issue', order: walkIn(cafe.id) })
  await disallow(store, owner, input)
  await expect(store.billing.save({ ...input, proof: '0'.repeat(64) }, owner)).rejects.toMatchObject(stale)
  const change = { kind: 'issue', order: walkIn(cafe.id, 'latte') } as const
  await expect(store.billing.save({ ...input, change }, owner)).rejects.toMatchObject(stale)
  const before = await read()
  const stock = await store.inventory.read()
  let attempts = 0
  const pending = new Promise((resolve, reject) => {
    withSessionCheck(() => ++attempts === 1, () => { store.billing.save(input, owner).then(resolve, reject) })
  })
  await expect(pending).rejects.toMatchObject(denied)
  expect(await read()).toEqual(before)
  expect(await store.inventory.read()).toEqual(stock)
  expect((await store.today()).count).toBe(0)
  await save(change)
  await expect(store.billing.save(input, owner)).rejects.toMatchObject(stale)
})

test('SAL-10 · locked periods block new posting, saved replays survive a lock, manual reversal refused', async () => {
  const { store, owner, cafe, company, start, today, proposal } = await practice()
  const change = { kind: 'issue', order: wholesale(cafe.id) } as const
  const request = await proposal(change)
  const saved = await store.billing.save(request, owner)
  const input = await proposal(change)
  const revision = (await store.books.books()).revision
  const base = { id: randomUUID(), companyId: company.id, revision }
  const reverse = { kind: 'reverse', original: saved.journal!, reason: 'Testing', date: today } as const
  await expect(store.books.saveBook({ ...base, change: reverse }, owner.username)).rejects.toThrow()
  await store.books.saveBook({ ...base, change: { kind: 'lock', start, reason: 'Reviewed' } }, owner.username)
  await expect(store.billing.save(input, owner)).rejects.toThrow(/locked/)
  expect(await store.billing.save(request, owner)).toEqual(saved)
  await expect(store.billing.save({ ...request, change: { ...change, order: wholesale(cafe.id, 3) } }, owner))
    .rejects.toMatchObject(stale)
  expect((await store.stock.read()).bread.outlet).toBe(10)
})

test('SAL-04/08 · a new physical allocation requires a fresh review even when the amount agrees', async () => {
  const { store, owner, cafe, draft, today } = await practice()
  await receiveBreadIngredients(store)
  const batch = await store.batches.save({
    operationId: randomUUID(), menuRevision: 0, recipeRevision: 1, productId: 'bread',
    quantity: 12, manufactured: today, days: 10,
  })
  await store.batches.complete(batch.number, 12)
  await store.batches.dispatch(batch.number, { operationId: randomUUID(), quantity: 12 })
  await store.batches.receive(batch.number, { operationId: randomUUID(), quantity: 12 })
  const input = await draft({ kind: 'issue', order: wholesale(cafe.id) })
  const prior = await store.billing.preview(input, owner)
  expect(prior.batches).toMatchObject([{ batch: 1, quantity: 2 }])
  const items = [{ productId: 'bread', quantity: 12 }]
  await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items })
  await expect(store.billing.save({ ...input, proof: prior.proof }, owner)).rejects.toMatchObject(stale)
  const current = await store.billing.preview(input, owner)
  expect(current.document?.totals).toEqual(prior.document?.totals)
  expect(current.batches).toMatchObject([{ batch: batch.number, quantity: 2 }])
  expect((await store.billing.save({ ...input, proof: current.proof }, owner)).batches).toEqual(current.batches)
})
