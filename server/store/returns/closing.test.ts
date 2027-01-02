import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { ClosingPreview } from '../../../shared/closing'
import { billingOwner as owner } from '../../../tests/billingFixture'
import { cashier, practice } from '../../../tests/posSetup'
import { approvalFor, fundedBooking, payoutFor } from '../../../tests/refundFixture'
import {
  approvalForSale, mixed, pendingSale, reviewedReturn, splitSale, type ReturnTeam,
} from '../../../tests/saleReturnFixture'

const conflict = { statusCode: 409 }
const dayCash = { cash: 12000, upi: 0, card: 0 }

function count({ day, version, stock, cash }: ClosingPreview) {
  return {
    id: randomUUID(), day, version, cash,
    counts: Object.fromEntries(stock.map(row => [row.batch, { bakery: row.bakery, outlet: row.outlet }])),
  }
}

async function closeAfterRefund({ store }: ReturnTeam, id: string) {
  const { closing } = store
  const { record, recount } = await closing.view(false)
  expect(record?.input.id).toBe(id)
  expect(record?.preview.refunds).toBeUndefined()
  expect(recount).toMatchObject({ orders: 1, tenders: dayCash, cash: 9000, refunds: { ...mixed, count: 1 } })
  await expect(closing.sign(recount!.day, owner.username, id)).rejects.toMatchObject(conflict)
  const updated = await closing.submit({ ...count(recount!), replaces: id }, cashier.username)
  await closing.sign(recount!.day, owner.username, updated.input.id)
  expect((await closing.view(false)).history).toEqual([record])
}

async function checkAccounts({ store, read }: ReturnTeam, id: string) {
  const { rows } = await read()
  expect(rows.filter(row => row.kind === 'credit').map(row => row.refund)).toEqual([0, 0])
  const { entries } = await store.books.books()
  expect(entries.filter(row => row.id === id)).toMatchObject([{ change: { kind: 'journal', lines: [
    { code: 'AR.REFUND', side: 'debit', paise: 18000 },
    { code: 'AR.CASH', side: 'credit', paise: mixed.cash },
    { code: 'AR.UPI', side: 'credit', paise: mixed.upi },
    { code: 'AR.CARD', side: 'credit', paise: mixed.card },
  ] } }])
}

test('OB-03G G2 · next-day payout clears both credits, retains gross and requires a fresh count', async () => {
  const team = await splitSale()
  const { store, advance, receipt } = team
  const { closing, saleReturns: desk } = store
  await closing.saveSettings({ secondSigner: owner.username, cutoff: '00:00' })
  const firstDay = (await closing.view(false)).preview
  expect(firstDay).toMatchObject({ orders: 1, tenders: mixed, cash: mixed.cash })
  const expired = await pendingSale(team, receipt)
  advance(1)
  await expect(desk.confirm(expired, cashier)).rejects.toMatchObject(conflict)
  await team.pay()
  const submitted = await closing.submit(count((await closing.view(false)).preview), cashier.username)
  await expect(desk.review({ action: 'record', receipt }, cashier)).rejects.toMatchObject({ statusCode: 400 })
  const payment = await reviewedReturn(desk, expired.request, cashier)
  const confirm = () => desk.confirm(payment, cashier)
  expect(await desk.pending(cashier)).toMatchObject([{ receipt, total: 18000 }])
  const [payout, other] = await Promise.all([confirm(), confirm()])
  expect(other).toEqual(payout)
  expect(await desk.pending(cashier)).toEqual([])
  await expect(desk.confirm({ ...payment, id: randomUUID() }, cashier)).rejects.toMatchObject(conflict)
  expect((await closing.view(true)).preview).toMatchObject({ orders: 1, tenders: mixed, cash: mixed.cash })
  expect((await closing.view(true)).preview.refunds).toBeUndefined()
  await closeAfterRefund(team, submitted.input.id)
  await checkAccounts(team, payment.id)
}, 60_000)

test('OB-03G G2 · Night Close adds both refund types while preserving their independent ledgers', async () => {
  const team = await practice()
  const { store, save, pay } = team
  const { booking, receipt } = await fundedBooking(team, 'upi')
  await save({ kind: 'cancel', original: booking.id, reason: 'Practice cancellation' })
  const draft = approvalFor(receipt.id, 'upi')
  await store.refunds.save(draft, owner)
  await store.refunds.save({ ...payoutFor(receipt.id, draft.id), reference: 'PRC-101' }, cashier)
  const advanceRefunds = await store.refunds.read(cashier)
  await team.approve()
  const sale = await pay()
  const desk = store.saleReturns
  expect(await desk.pending(cashier)).toEqual([])
  await desk.confirm(await reviewedReturn(desk, approvalForSale(sale.number)), owner)
  const record = await reviewedReturn(desk, { action: 'record', receipt: sale.number }, cashier)
  await desk.confirm(record, cashier)
  expect(await store.refunds.read(cashier)).toEqual(advanceRefunds)
  expect((await store.advances.read(cashier)).refunded).toEqual([receipt.id])
  expect((await store.closing.view(false)).preview).toMatchObject({
    cash: 0, orders: 1, advanceCount: 1, tenders: { cash: 12000, upi: 20000, card: 0 },
    refunds: { cash: 12000, upi: 20000, card: 0, count: 2 },
  })
}, 60_000)

test('OB-03G G3 · an intervening period lock preserves outstanding payables and blocks the payout', async () => {
  const team = await splitSale()
  const { store, company, start, receipt } = team
  const command = await pendingSale(team, receipt)
  const { revision } = await store.books.books()
  const change = { kind: 'lock' as const, start, reason: 'Practice lock' }
  await store.books.saveBook({ companyId: company.id, revision, id: randomUUID(), change }, owner.username)
  await expect(store.saleReturns.confirm(command, cashier)).rejects.toThrow(/locked/i)
  expect((await store.closing.view(false)).preview.refunds).toBeUndefined()
  expect(await store.saleReturns.pending(cashier)).toMatchObject([{ receipt }])
  expect((await team.read()).rows.filter(row => row.refund).map(row => row.refund)).toEqual([12000, 6000])
}, 60_000)
