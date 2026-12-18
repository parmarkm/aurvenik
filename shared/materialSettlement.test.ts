import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { billTotals, type BillLine, type MaterialBill } from './materialBills'
import { availableCredit, billBalance, returnCredit, settlementInputSchema, type SettlementInput } from './materialSettlement'

const billId = randomUUID()
const receiptId = randomUUID()
const date = '2026-12-18'
const line: BillLine = {
  code: 'PKG-0001', name: 'Bread bag', kind: 'packaging', receiptId, amount: 95, tax: 5, quantity: 3,
}
const bill: MaterialBill = {
  supplier: 'Supplier', invoiceDate: date, invoiceNumber: 'INV1', operationId: billId, lines: [line],
  receivedBy: 'chef', receivedAt: date + 'T00:00:00Z', ...billTotals([line]),
}
const reference = { billId, date, operationId: randomUUID(), reference: 'CN/001', reason: 'Incorrect size' }
const returned = { ...reference, receiptId, action: 'return' as const, quantity: 1, amount: 33 }

test('each supplier action accepts exactly its own fields and whole quantities in base units', () => {
  const valid = (input: unknown) => settlementInputSchema.safeParse(input).success
  const payment = { ...reference, action: 'payment', amount: 1, reason: undefined }
  expect(valid(payment)).toBe(true)
  expect(valid({ ...payment, action: 'credit' })).toBe(false)
  expect(valid({ ...payment, amount: 0 })).toBe(false)
  expect(valid({ ...returned, amount: 0 })).toBe(true)
  for (const fields of [
    { operationId: 'x' }, { billId: '' }, { receiptId: '1' }, { date: '2026-02-29' },
    { quantity: 0 }, { quantity: 1.5 }, { reference: ' ' }, { reason: ' ' }, { reason: 'line\nbreak' },
    { amount: -1 }, { amount: 1.4 }, { action: 'credit' }, { action: 'payment' }, { actor: 'forged' },
  ]) expect(valid({ ...returned, ...fields })).toBe(false)
})

test('tax-inclusive partial returns recover the original paise once across all splits', () => {
  const rows: SettlementInput[] = [{ ...returned, receiptId: randomUUID(), billId: randomUUID() }]
  const amounts = [1, 2, 3].map(index => {
    const amount = returnCredit(line, 1, rows, bill)
    rows.push({ ...returned, operationId: randomUUID(), reference: 'R' + index, amount })
    return amount
  })
  expect(amounts).toEqual([33, 34, 33])
  expect(returnCredit(line, 3, [], bill)).toBe(100)
  expect(returnCredit(line, 1.5, [], bill)).toBe(0)
  expect(returnCredit({ ...line, quantity: 1000 }, 1, [], bill)).toBe(0)
  const large = { ...line, amount: 1_000_000_000_000, tax: 999_999_999_965, quantity: 100_000_000 }
  expect(returnCredit(large, 50_000_000, [])).toBe(999_999_999_983)
})

test('an invoice can accrue a supplier credit after payment, capped at its original gross', () => {
  const rows: SettlementInput[] = [
    { ...reference, action: 'credit', amount: 80 },
    { ...reference, action: 'payment', amount: 70 },
    { ...reference, action: 'credit', amount: 80, billId: randomUUID() },
  ]
  expect(billBalance(bill, rows)).toEqual({ paid: 70, credited: 80, due: 0, credit: 50 })
  expect(availableCredit(bill, rows)).toBe(20)
  expect(returnCredit(line, 2, rows, bill)).toBe(20)
  rows.push({ ...returned, quantity: 2, amount: 20 })
  expect(billBalance(bill, rows)).toEqual({ paid: 70, credited: 100, due: 0, credit: 70 })
  expect(returnCredit(line, 1, rows, bill)).toBe(0)
})
