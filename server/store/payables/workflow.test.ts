import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { trialBalance } from '../../../shared/books/trial'
import { suggestedCodes } from '../../../shared/payableJournal'
import { advances, deliveries, payableRows, type PayableBook } from '../../../shared/payables'
import { date, gstin, payableClock, payableOwner, setupPayables, supplier } from '../../../tests/payableFixture'
import { openStore } from '../index'

async function practice(withInvoice = true) {
  const store = await openStore(undefined, payableClock)
  onTestFinished(() => store.close())
  return { store, ...await setupPayables(store, true, withInvoice) }
}
type Practice = Awaited<ReturnType<typeof practice>>
const reason = 'Reviewed purchase'
const destination = 'inventory'
const evidence = 'Test statement'
const stamp = { date, reason, destination } as const

function balances({ books }: PayableBook) {
  const trial = trialBalance(books, '2026-04-01')!
  expect(trial.balanced).toBe(true)
  return Object.fromEntries(Object.entries(suggestedCodes)
    .map(([key, code]) => [key, Number(trial.rows.find(row => row.code === code)!.end)]))
}

async function split({ store, siteId, receiptId, post, save }: Practice, quantity: number, revision: number) {
  const billId = randomUUID()
  await store.supply.save({
    siteId, operationId: billId, revision, change: {
      action: 'invoice', supplier, gstin, invoiceNumber: 'B0' + revision, invoiceDate: date,
      lines: [{ receiptId, quantity: quantity * 1_000_000, base: quantity * 10000, discount: 0, freight: 0,
        cgst: quantity * 900, sgst: quantity * 900, igst: 0, cess: 0 }],
    },
  }, payableOwner)
  return save({ ...post, checkId: undefined, billId })
}

test('AP-02,03,10 · split a 10 kg accrual across two bills including the last paisa without new stock', async () => {
  const p = await practice(false)
  await p.save({ action: 'accrue', receiptId: p.receiptId, date, reason, amount: 100001 })
  expect(balances(await p.read())).toMatchObject({ inventory: 100001, unbilled: -100001, payable: 0 })
  await split(p, 6, 1)
  const first = await p.read()
  expect(deliveries(first)).toMatchObject([{ unbilled: 4_000_000, unposted: 4_000_000, outstanding: 40000 }])
  expect(balances(first)).toMatchObject({ inventory: 100000, unbilled: -40000, pending: 10800, payable: -70800 })
  await split(p, 4, 2)
  const end = await p.read()
  expect(balances(end)).toMatchObject({ inventory: 100000, unbilled: 0, pending: 18000, payable: -118000 })
  expect((await p.store.supply.read(payableOwner)).lots).toMatchObject([{ available: 10_000_000, unbilled: 0 }])
})

test('AP-03,08,09 · trace three input-credit determinations, claim, reversal and reclaim through Books', async () => {
  const { read, save, billId, receiptId, post, checkId } = await practice()
  await save(post)
  expect((await read()).checks[0].id).toBe(checkId)
  const line = { ...stamp, billId, receiptId, evidence }
  const review = {
    ...line, action: 'reviewITC', statement: 'matched', ims: 'accepted', reviewer: 'Practice owner', due: '2027-01-20',
  } as const
  await expect(save({ ...line, action: 'claimITC', amount: 1 })).rejects.toThrow()
  for (const [use, eligible] of [['eligible', 18000], ['blocked', 0], ['shared', 10800]] as const) {
    await save({ ...review, use, eligible })
    const book = await read()
    const cost = 118000 - eligible
    expect(payableRows(book)).toMatchObject([{ due: 118000, cost }])
    expect(balances(book)).toMatchObject({ payable: -118000, inventory: cost, pending: 0, eligible })
  }
  await save({ ...line, action: 'claimITC', amount: 10800 })
  await save({ ...line, action: 'reverseITC', amount: 1800 })
  expect(balances(await read())).toMatchObject({ eligible: 0, claimed: 9000, reversed: 1800 })
  await save({ ...line, action: 'reclaimITC', amount: 1800 })
  expect(balances(await read())).toMatchObject({ eligible: 0, claimed: 10800, reversed: 0 })
  await expect(save({ ...line, action: 'reclaimITC', amount: 1 })).rejects.toThrow()
})

test('AP-04,05,06 · advance application, payment, price notes and final settlement move cash only once', async () => {
  const { store, billId, read, save, post } = await practice()
  const prior = await store.supply.read(payableOwner)
  const input = { date, reason, amount: 25000 }
  const { operationId: advanceId } = await save({ ...input, action: 'advance', supplier, reference: 'ADV' })
  await save(post)
  await save({ ...input, action: 'applyAdvance', billId, advanceId, reference: 'SET' })
  expect(advances(await read())).toMatchObject([{ remaining: 0 }])
  expect(balances(await read())).toMatchObject({ bank: -25000, advance: 0, payable: -93000 })
  await expect(save({ ...input, action: 'applyAdvance', billId, advanceId, reference: 'SET2' })).rejects.toThrow()
  const payment = { ...input, action: 'payment', billId, reference: 'TEST-PAY' } as const
  await save(payment)
  await expect(save(payment)).rejects.toThrow()
  await expect(save({ ...payment, amount: 68001, reference: 'Excess' })).rejects.toThrow()
  await save({ ...stamp, action: 'credit', billId, amount: 900, reference: 'CN1' })
  await save({ ...stamp, action: 'debit', billId, amount: 200, reference: 'DN1' })
  await save({ ...payment, amount: 67300, reference: 'Final' })
  const book = await read()
  expect(payableRows(book)).toMatchObject([{ due: 0, paid: 117300, credited: 700, cost: 99300 }])
  expect(balances(book)).toMatchObject({ payable: 0, inventory: 99300, pending: 18000, bank: -117300 })
  expect((await store.supply.read(payableOwner)).lots).toEqual(prior.lots)
})

test('AP-03,08 · a legacy invoice includes its earlier payment once. Unverified tax stays pending', async () => {
  const { store, save, read, post, proposal } = await practice(false)
  const billId = randomUUID()
  const { lines } = await store.materialBills.receive({
    operationId: billId, supplier, invoiceNumber: 'Legacy', invoiceDate: date,
    lines: [{ code: 'PKG-0001', quantity: 10, amount: 100000, tax: 18000, lot: 'Other' }],
  }, payableOwner.username)
  const input = { ...post, billId, checkId: undefined }
  const stale = await proposal(input)
  await store.materialSettlements.save({
    action: 'payment', billId, operationId: randomUUID(), amount: 25000, reference: 'Old', date,
  }, payableOwner.username)
  await expect(store.payables.save(stale, payableOwner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(save({ ...post, billId })).rejects.toThrow(/purchase assessment/)
  await save(input)
  expect(balances(await read())).toMatchObject({ inventory: 100000, pending: 18000, bank: -25000, payable: -93000 })
  await expect(save({
    ...stamp, billId, receiptId: lines[0].receiptId, action: 'reviewITC', eligible: 18000, use: 'eligible',
    evidence, statement: 'matched', ims: 'accepted', reviewer: 'Practice owner', due: '2027-01-20',
  })).rejects.toThrow(/components/)
  expect(payableRows(await read())).toMatchObject([{ due: 93000, paid: 25000, taxes: [{ credit: { pending: 18000 } }] }])
})
