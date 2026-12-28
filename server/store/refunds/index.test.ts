import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { approvalFor, fundedBooking, payoutFor, receiveAdvance, type RefundSample } from '../../../tests/refundFixture'
import { advanceBooking } from '../../../tests/advanceFixture'
import { cashier, practice } from '../../../tests/posSetup'
import { billingOwner as owner } from '../../../tests/billingFixture'
import { openStore } from '../index'
import type { ClosingPreview } from '../../../shared/closing'

const chef = { username: 'chef', role: 'executive-chef' } as const
const denied = { statusCode: 403 }
const conflict = { statusCode: 409 }

async function cancel(team: RefundSample, original: string) {
  await team.save({ kind: 'cancel', original, reason: 'Customer cancelled the booking' })
}

function count({ day, version, stock }: ClosingPreview) {
  return {
    id: randomUUID(), day, version, cash: 0,
    counts: Object.fromEntries(stock.map(row => [row.batch, { bakery: row.bakery, outlet: row.outlet }])),
  }
}

async function cancelledCash(path: string) {
  const team = await practice(path)
  try {
    const { store, company } = team
    const { booking, receipt } = await fundedBooking(team)
    await cancel(team, booking.id)
    await expect(store.refunds.read(chef)).rejects.toMatchObject(denied)
    const { revision } = await store.directory.read()
    await store.directory.save({ ...chef, revision, operationId: randomUUID(), active: true, password: randomUUID() }, owner.username)
    const before = await store.books.books()
    const draft = approvalFor(receipt.id)
    const attempts = await Promise.all([store.refunds.save(draft, chef), store.refunds.save(draft, chef)])
    expect(attempts[0]).toEqual(attempts[1])
    expect(attempts[0]).toMatchObject({ amount: 20000, booking: booking.id, actor: chef.username })
    expect(await store.books.books()).toEqual(before)
    expect(JSON.stringify(await store.refunds.read(chef))).not.toMatch(/Practice Buyer|Example Road/)
    expect((await store.closing.view(false)).preview).toMatchObject({ orders: 0, cash: 20000, advanceCollected: 20000 })
    await store.closing.saveSettings({ cutoff: '00:00', secondSigner: owner.username })
    return { draft, receipt, company }
  } finally { await team.store.close() }
}

async function exerciseClose(store: RefundSample['store'], command: ReturnType<typeof payoutFor>) {
  const before = await store.closing.view(false)
  const submitted = await store.closing.submit(count(before.preview), cashier.username)
  const [payout, replay] = await Promise.all([store.refunds.save(command, cashier), store.refunds.save(command, cashier)])
  expect(payout).toMatchObject({ id: command.id, amount: 20000 })
  expect(replay).toEqual(payout)
  await expect(store.refunds.save({ ...command, id: randomUUID() }, cashier)).rejects.toMatchObject(conflict)
  await expect(store.closing.sign(submitted.input.day, owner.username, submitted.input.id)).rejects.toMatchObject(conflict)
  const after = await store.closing.view(false)
  expect(after.record).toEqual(submitted)
  expect(after.recount).toMatchObject({ cash: -20000, orders: 0, refunds: { cash: 20000, upi: 0, card: 0, count: 1 } })
  expect((await store.closing.view(true)).preview).toMatchObject({ cash: 20000, orders: 0, advanceCollected: 20000 })
}

async function verifyRestart(path: string, clock: () => Date, command: ReturnType<typeof payoutFor>, company: string, receipt: string) {
  const reopened = await openStore(path, clock, true)
  try {
    const proof = (await reopened.refunds.read(cashier))[0].payout
    expect(await reopened.refunds.save(command, cashier)).toEqual(proof)
    await expect(reopened.refunds.save({ ...command, reference: 'CHANGED' }, cashier)).rejects.toMatchObject(conflict)
    expect((await reopened.advances.read(cashier)).refunded).toEqual([receipt])
    const ledger = (await reopened.books.books()).entries.filter(row => row.id === command.id)
    expect(ledger).toMatchObject([{ companyId: company, change: { kind: 'journal', lines: [
      { code: 'AR.CASH', side: 'credit', paise: 20000 }, { code: 'AR.ADVANCE', side: 'debit', paise: 20000 },
    ] } }])
  } finally { await reopened.close() }
}

test('PAY-04A–C · approve separately, refund across trading days and replay after restart', async () => {
  const path = await mkdtemp(join(tmpdir(), 'refund-reopen-'))
  onTestFinished(() => rm(path, { recursive: true, force: true }))
  const { draft, receipt, company } = await cancelledCash(path)
  const clock = () => new Date('2026-12-22T09:30:00.000Z')
  const store = await openStore(path, clock, true)
  const command = payoutFor(receipt.id, draft.id)
  try {
    await exerciseClose(store, command)
    const log = (await store.activity.read({ search: 'Advance refund' })).events
    expect(log.map(({ actor, action }) => [actor, action])).toEqual([
      [cashier.username, 'Advance refund recorded'], [chef.username, 'Advance refund approved'],
    ])
    expect(await store.today()).toMatchObject({ count: 0, total: 0 })
  } finally { await store.close() }
  await verifyRestart(path, clock, command, company.id, receipt.id)
}, 90_000)

test('PAY-04A/B · enforce cancellation, role, exception and immutable receipt-by-receipt approvals', async () => {
  const team = await practice()
  const { store } = team
  const { booking, receipt } = await fundedBooking(team, 'upi')
  const cash = await receiveAdvance(team, booking.id, 15000, 'cash')
  const draft = approvalFor(receipt.id)
  await expect(store.refunds.save(draft, owner)).rejects.toThrow('cancelled pre-order')
  await cancel(team, booking.id)
  await expect(store.refunds.save(draft, cashier)).rejects.toMatchObject(denied)
  await expect(store.refunds.save(draft, owner)).rejects.toThrow('exception reason')
  await expect(store.refunds.save(payoutFor(receipt.id, draft.id), cashier)).rejects.toMatchObject(conflict)
  await store.refunds.save({ ...draft, exception: 'Customer approved cash return' }, owner)
  await expect(store.refunds.save({ ...draft, method: 'upi' }, owner)).rejects.toMatchObject(conflict)
  await expect(store.refunds.save(approvalFor(cash.id, 'upi'), owner)).rejects.toThrow(/exception reason/)
  const other = { ...approvalFor(cash.id, 'upi'), exception: 'Customer requested UPI' }
  await store.refunds.save(other, owner)
  await expect(store.refunds.save(payoutFor(receipt.id, other.id), cashier)).rejects.toMatchObject(conflict)
  await store.refunds.save({ ...payoutFor(receipt.id, draft.id), reference: 'PRC-01' }, cashier)
  await store.refunds.save(payoutFor(cash.id, other.id), cashier)
  expect((await store.closing.view(false)).preview).toMatchObject({
    cash: -5000, tenders: { cash: 15000, upi: 20000 }, refunds: { cash: 20000, upi: 15000, card: 0, count: 2 },
  })
}, 60_000)

test('PAY-04B/C · a locked period blocks a payout after approval and preserves the close plus balance', async () => {
  const team = await practice()
  const { store, company, start } = team
  const { booking, receipt } = await fundedBooking(team, 'upi')
  await cancel(team, booking.id)
  const empty = await advanceBooking(team, 'cash', false)
  await cancel(team, empty.id)
  const draft = approvalFor(receipt.id, 'upi')
  await store.refunds.save(draft, owner)
  const { revision } = await store.books.books()
  await store.books.saveBook({ companyId: company.id, id: randomUUID(), revision, change: { kind: 'lock', start, reason: 'Reviewed' } }, owner.username)
  await expect(store.refunds.save(payoutFor(receipt.id, draft.id), cashier)).rejects.toThrow(/locked/i)
  const [row] = await store.refunds.read(cashier)
  expect(row.approval?.id).toBe(draft.id)
  expect(row.payout).toBeUndefined()
  expect((await store.closing.view(false)).preview.refunds).toBeUndefined()
  expect(await store.refunds.read(cashier)).toEqual([row])
}, 60_000)

test('PAY-04C · a late card payout reopens a signed close even with identical cash', async () => {
  const team = await practice()
  const { store } = team
  const booking = await advanceBooking(team)
  const { policy } = await team.read()
  await team.save({ kind: 'setup', policy: { ...policy!, mapping: { ...policy!.mapping, card: 'AR.CARD' } } })
  const receipt = await receiveAdvance(team, booking.id, 20000, 'card')
  await cancel(team, booking.id)
  const draft = approvalFor(receipt.id, 'card')
  await store.refunds.save(draft, owner)
  await store.closing.saveSettings({ cutoff: '00:00', secondSigner: owner.username })
  const { preview } = await store.closing.view(false)
  const submitted = await store.closing.submit(count(preview), cashier.username)
  const signed = await store.closing.sign(preview.day, owner.username, submitted.input.id)
  await store.refunds.save(payoutFor(receipt.id, draft.id), cashier)
  const after = await store.closing.view(false)
  expect(after.record).toEqual(signed)
  expect(after.recount).toMatchObject({ cash: 0, tenders: { card: 20000 }, refunds: { card: 20000, count: 1 } })
  const replacement = { ...count(after.recount!), replaces: submitted.input.id }
  await store.closing.submit(replacement, cashier.username)
  expect((await store.closing.view(false)).record?.signature).toBeUndefined()
  await store.closing.sign(preview.day, owner.username, replacement.id)
  expect((await store.closing.view(false)).history).toEqual([signed])
}, 60_000)
