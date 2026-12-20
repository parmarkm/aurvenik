import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { BillLine, MaterialBill } from './materialBills'
import {
  availableCredit, billBalance, checkSettlement, returnParts, settlementInputSchema, type MaterialSettlement,
} from './materialSettlement'

const date = '2026-12-20'
const supplier = 'Bakery Mill'
const receiptId = randomUUID()
const line: BillLine = {
  code: 'ING-0001', name: 'Flour', kind: 'ingredient', quantity: 1.5, receiptId, amount: 100, tax: 17,
}
const invoiceNumber = 'Split-1'
const bill: MaterialBill = {
  invoiceDate: date, supplier, matched: true, siteId: randomUUID(), invoiceNumber, operationId: randomUUID(),
  receivedBy: 'chef', receivedAt: date, subtotal: 100, tax: 17, total: 117, lines: [line],
}
const details = {
  operationId: randomUUID(), actor: 'owner', at: date, date, supplier, billId: bill.operationId,
  reference: 'Adjustment', invoiceNumber, reason: 'Check',
}
const debit = { ...details, action: 'credit', debit: true, amount: 20 } as const
const returned = { ...details, action: 'return', receiptId, quantity: 0.5, amount: 39 } as const

test('AP-06 debit, credit and full payment adjust one liability without changing the old write schema', () => {
  const credit = { ...details, action: 'credit', amount: 10 } as const
  const payment = { ...details, action: 'payment', amount: 127 } as const
  const rows = [debit, credit]
  expect(settlementInputSchema.safeParse(debit).success).toBe(false)
  expect(settlementInputSchema.safeParse(returned).success).toBe(false)
  expect(availableCredit(bill, rows)).toBe(127)
  expect(billBalance(bill, rows)).toEqual({ paid: 0, credited: -10, due: 127, credit: 0 })
  expect(checkSettlement(bill, rows, payment)).toBeUndefined()
  expect(() => checkSettlement(bill, rows, { ...payment, amount: 128 })).toThrow(/outstanding/)
  expect(billBalance(bill, [...rows, payment, returned])).toMatchObject({ due: 0, credit: 39 })
})

test('AP-07 exact measured split returns conserve both net and tax, regardless of other invoice allocations', () => {
  const rows: MaterialSettlement[] = [{ ...returned, billId: randomUUID() }, { ...returned, receiptId: randomUUID(), amount: 0 }]
  for (const [net, tax] of [[33, 6], [34, 5], [33, 6]]) {
    const split = returnParts(line, 0.5, rows, bill)
    expect(split).toEqual({ net, tax })
    rows.push({ ...returned, operationId: randomUUID(), amount: net + tax })
  }
  expect(billBalance(bill, rows).due).toBe(0)
  expect(() => returnParts(line, 0.001, rows, bill)).toThrow(/remaining invoiced/)
  expect(() => returnParts(line, 0.0001, [], bill)).toThrow(/milligrams/)
  expect(() => returnParts({ ...line, kind: 'packaging', quantity: 2 }, 1.5, [], bill)).toThrow(/packaging/)
  expect(() => returnParts(line, 1.5, [{ ...details, action: 'credit', amount: 1 }], bill)).toThrow(/remaining credit/)
})

test('AP-07 carries the legacy gross rounding remainder to the final returned portion', () => {
  const item: BillLine = { ...line, amount: 95, tax: 5, quantity: 3, kind: 'packaging' }
  const rows = [{ ...returned, quantity: 1, amount: 33 }]
  expect(returnParts(item, 2, rows, bill)).toEqual({ net: 63, tax: 4 })
})
