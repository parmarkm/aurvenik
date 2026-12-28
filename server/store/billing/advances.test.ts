import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { advanceBooking, draftAdvance } from '../../../tests/advanceFixture'
import { billingActions } from '../../../tests/billingFixture'
import { cashier, practice } from '../../../tests/posSetup'
import { openStore } from '../index'

const dayTwo = () => new Date('2026-12-22T09:30:00.000Z')
type Store = Awaited<ReturnType<typeof openStore>>

async function checkOrigin(store: Store, id: string) {
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 20000, orders: 0, advanceCollected: 20000 })
  const ledger = (await store.books.books()).entries.find(row => row.id === id)
  expect(ledger?.change).toMatchObject({ lines: [
    { code: 'AR.CASH', side: 'debit', paise: 20000 },
    { code: 'AR.ADVANCE', side: 'credit', paise: 20000 },
  ] })
  expect((await store.inventory.read()).balances.find(row => row.name === 'Coffee beans')?.used).toBe(0)
}

async function receive(path: string) {
  const team = await practice(path)
  const { store } = team
  try {
    const booking = await advanceBooking(team)
    const draft = draftAdvance(booking.id)
    const { advances } = store
    const { proof, total, remaining } = await advances.preview(draft, cashier)
    expect({ total, remaining }).toEqual({ total: 50000, remaining: 30000 })
    const approval = { ...draft, proof }
    await expect(advances.save({ ...approval, amount: 19000 }, cashier)).rejects.toMatchObject({ statusCode: 409 })
    const [first, repeat] = await Promise.all([advances.save(approval, cashier), advances.save(approval, cashier)])
    expect(repeat).toEqual(first)
    await checkOrigin(store, draft.id)
    return { booking, first, approval }
  } finally { await store.close() }
}

async function checkPickup(store: Store, booking: string) {
  const { owner, proposal } = billingActions(store)
  const input = await proposal({ kind: 'fulfil', original: booking })
  const first = await store.billing.save(input, owner)
  expect(await store.billing.save(input, owner)).toEqual(first)
  expect(first.document).toMatchObject({ advance: 20000, totals: { payable: 50000 } })
  const ledger = (await store.books.books()).entries.find(row => row.id === first.id)
  expect(ledger?.change).toMatchObject({ lines: [
    { code: 'AR.ADVANCE', side: 'debit', paise: 20000 }, { code: 'AR.CASH', side: 'debit', paise: 30000 },
    { code: 'AR.SALES', side: 'credit', paise: 47619 }, { code: 'OUT.CGST', side: 'credit', paise: 1191 },
    { code: 'OUT.SGST', side: 'credit', paise: 1190 },
  ] })
  expect(await store.today()).toMatchObject({ count: 1, total: 50000, sales: [{ advance: 20000 }] })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 30000, orders: 1 })
  expect((await store.closing.view(true)).preview).toMatchObject({ cash: 20000, orders: 0, advanceCollected: 20000 })
  expect((await store.inventory.read()).balances.find(row => row.name === 'Coffee beans')?.used).toBe(90)
}

test('PAY-03A–D · ₹200 liability and ₹300 pickup survive retry and reconcile across trading days', async () => {
  const path = await mkdtemp(join(tmpdir(), 'advance-pickup-'))
  onTestFinished(() => rm(path, { recursive: true, force: true }))
  const { booking, first, approval } = await receive(path)
  const store = await openStore(path, dayTwo, true)
  try {
    expect(await store.advances.save(approval, cashier)).toEqual(first)
    await checkPickup(store, booking.id)
    expect((await store.advances.read(cashier)).bookings[0].status).toBe('applied')
  } finally { await store.close() }
}, 90_000)

test('PAY-03A/B/D · enforce stopped accounts, advance terms, amount and funded cancellation', async () => {
  const team = await practice()
  const { store, save } = team
  const booking = await advanceBooking(team)
  const { advances } = store
  const draft = draftAdvance(booking.id, 20000, 'upi')
  await expect(advances.read({ username: 'chef', role: 'executive-chef' })).rejects.toMatchObject({ statusCode: 403 })
  await expect(advances.preview({ ...draft, amount: 50001 }, cashier)).rejects.toThrow('exceeds')
  const { proof } = await advances.preview(draft, cashier)
  await advances.save({ ...draft, proof }, cashier)
  await expect(advances.preview(draftAdvance(booking.id, 30001), cashier)).rejects.toThrow('exceeds')
  await save({ kind: 'cancel', original: booking.id, reason: 'Practice cancellation' })
  const status = await advances.read(cashier)
  expect(status.bookings[0]).toMatchObject({ status: 'refund-due', received: 20000 })
  expect(JSON.stringify(status)).not.toContain('Practice Buyer')
  await expect(advances.preview(draftAdvance(booking.id), cashier)).rejects.toThrow('already closed')
  expect(await store.today()).toMatchObject({ count: 0 })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 0, tenders: { upi: 20000 } })
}, 60_000)

test.each([
  { paid: 20000, due: 30000, credit: 1, sales: 0 },
  { paid: 50000, due: 0, credit: undefined, sales: 1 },
])('PAY-03C · apply $paid paise and put only the remaining $due on account', async ({ paid, due, credit, sales }) => {
  const team = await practice()
  const { store, advance, save, read } = team
  const booking = await advanceBooking(team, 'credit')
  const draft = draftAdvance(booking.id, paid)
  const { proof } = await store.advances.preview(draft, cashier)
  await store.advances.save({ ...draft, proof }, cashier)
  advance(1)
  const invoice = await save({ kind: 'fulfil', original: booking.id })
  expect((await read()).rows.find(row => row.id === invoice.id)?.outstanding).toBe(due)
  expect(invoice.document).toMatchObject({ advance: paid, due: '2027-01-05', totals: { payable: 50000 } })
  const { preview } = await store.closing.view(false)
  expect(preview).toMatchObject({ cash: 0, orders: sales })
  expect(preview.creditOrders).toBe(credit)
}, 60_000)

test('PAY-03A · a later settings change does not enable advances on a booking made with no advance terms', async () => {
  const team = await practice()
  const legacy = await advanceBooking(team, 'cash', false)
  const current = await advanceBooking(team)
  const { advances } = team.store
  await expect(advances.preview(draftAdvance(legacy.id), cashier)).rejects.toThrow('no advance in its booked terms')
  const { bookings } = await advances.read(cashier)
  expect(bookings.map(row => row.id)).toEqual([current.id])
}, 60_000)

test('PAY-03D · a late advance requires a fresh cash count and preserves the submitted draft', async () => {
  const team = await practice()
  const booking = await advanceBooking(team)
  const { closing, advances } = team.store
  await closing.saveSettings({ cutoff: '00:00', secondSigner: team.owner.username })
  const { preview } = await closing.view(false)
  const count = { id: draftAdvance(booking.id).id, day: preview.day, version: preview.version, cash: 0,
    counts: Object.fromEntries(preview.stock.map(row => [row.batch, { bakery: row.bakery, outlet: row.outlet }])) }
  const submitted = await closing.submit(count, cashier.username)
  const draft = draftAdvance(booking.id)
  const reviewed = await advances.preview(draft, cashier)
  await advances.save({ ...draft, proof: reviewed.proof }, cashier)
  await expect(closing.sign(count.day, team.owner.username, count.id)).rejects.toMatchObject({ statusCode: 409 })
  const { recount, record } = await closing.view(false)
  expect(record).toEqual(submitted)
  expect(recount).toMatchObject({ cash: 20000, advanceCount: 1, orders: 0 })
}, 60_000)
