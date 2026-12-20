import { expect, test } from 'vitest'
import type { InventoryView } from '../../../shared/inventory'
import { billTotals, type MaterialBill } from '../../../shared/materialBills'
import type { MaterialSettlement } from '../../../shared/materialSettlement'
import { accountsFor, accountTotals, supplierBalances } from './accounts'
import { invoiceDay } from './billDraft'
import { searchAccounts, selectBill } from './billSearch'
import { blocked, reviewSettlement, settlementRestriction, settlementTitle, startSettlement } from './settlementDraft'

const at = '2026-12-18T08:22:00Z'
const today = '2026-12-18'
const actor = 'owner'
const receiptId = crypto.randomUUID()
const operationId = crypto.randomUUID()
const line = {
  name: 'Bread bag', kind: 'packaging' as const, code: 'PKG-0001', lot: 'BAG', quantity: 10, amount: 10000, tax: 500, receiptId,
}

function purchase(supplier: string, invoiceNumber: string): MaterialBill {
  return {
    supplier, invoiceNumber, invoiceDate: '2026-12-17', operationId: crypto.randomUUID(), lines: [line],
    receivedAt: at, receivedBy: actor, ...billTotals([line]),
  }
}

const one = purchase('City Mill', 'CM-01')
const two = purchase('CITY MILL', 'CM-02')
const other = purchase('Other', 'CM-01')
const payment: MaterialSettlement = {
  action: 'payment', amount: 10000, operationId, billId: one.operationId, supplier: one.supplier, actor, at,
  date: today, invoiceNumber: one.invoiceNumber, reference: 'BANK01',
}
const credit: MaterialSettlement = {
  ...payment, operationId: crypto.randomUUID(), action: 'credit', amount: 700, reason: 'Price correction', reference: 'CN01',
}
const accounts = accountsFor([one, two, other], [payment, credit])
const view: InventoryView = {
  revision: '1', balances: [], movements: [], lots: [{ receiptId, remaining: 7, expired: false }],
  reviews: [{
    actor, at, operationId: crypto.randomUUID(), action: 'dispose', reason: 'Damaged', status: 'pending', expected: 7,
    name: line.name, kind: line.kind, quantity: 2, heldPicks: [{ receiptId, quantity: 2 }],
  }],
}
const context = { account: accountsFor([one], [payment])[0], view }

test('supplier subtotals keep open invoices and credit separate and support drill-down by exact supplier', () => {
  expect(accountTotals(accounts)).toEqual({ total: 31500, due: 21000, credit: 200 })
  expect(supplierBalances(accounts)).toEqual([
    { supplier: 'City Mill', total: 21000, due: 10500, credit: 200, count: 2 },
    { supplier: 'Other', total: 10500, due: 10500, credit: 0, count: 1 },
  ])
  expect(searchAccounts(accounts, '', 'city mill', true)).toEqual([accounts[1]])
  expect(searchAccounts(accounts, 'cn 01', '', false)).toEqual([accounts[0]])
  expect(searchAccounts(accounts, 'BANK', '', false)).toEqual([accounts[0]])
})

test('financial prompts only open one unambiguous invoice, never a partial match', () => {
  for (const action of ['payment', 'return', 'credit'] as const) {
    const request = { action, invoiceNumber: 'cm-01' }
    expect(selectBill([one, other], request)).toBeUndefined()
    expect(selectBill([one, other], { ...request, supplier: 'City Mill' })).toBe(one)
    expect(selectBill([one], { action, invoiceNumber: 'CM-0' })).toBeUndefined()
  }
})

test('a reviewed payment cannot exceed due, backdate the invoice or carry partial paise', () => {
  const draft = { ...startSettlement(context, 'payment', today), amount: '5.00', reference: 'PAY-2' }
  expect(reviewSettlement(context, draft, operationId, today)).toMatchObject({
    operationId, reference: 'PAY-2', amount: 500, billId: one.operationId,
  })
  for (const amount of ['5.01', '1.234', '0', '1e-1']) {
    expect(reviewSettlement(context, { ...draft, amount }, operationId, today)).toMatch(/positive amount/)
  }
  for (const date of ['2026-12-16', '2026-12-19']) {
    expect(reviewSettlement(context, { ...draft, date }, operationId, today)).toMatch(/invoice date/)
  }
  expect(blocked({ account: accounts[0], view }, 'payment')).toMatch(/no outstanding/)
})

test('a price-only credit may create supplier credit, but requires a reason and cannot exceed the invoice', () => {
  const creditContext = { account: accounts[0], view }
  const draft = { ...startSettlement(creditContext, 'credit', today), reference: 'CN-02', amount: '98' }
  expect(reviewSettlement(creditContext, draft, operationId, today)).toMatch(/reason/)
  const valid = { ...draft, reason: 'Supplier discount' }
  const input = reviewSettlement(creditContext, valid, operationId, today)
  expect(input).toMatchObject({ amount: 9800, action: 'credit', reason: 'Supplier discount' })
  expect(input).not.toHaveProperty('receiptId')
  expect(reviewSettlement(creditContext, { ...valid, amount: '98.01' }, operationId, today)).toMatch(/positive amount/)
})

test('a supplier return reviews just the chosen lot, subtracts held quantities and previews tax-inclusive credit', () => {
  const draft = {
    ...startSettlement(context, 'return', today), reference: 'CR-01', reason: 'Damaged shipment', quantity: '5',
  }
  const input = reviewSettlement(context, draft, operationId, today)
  expect(input).toMatchObject({ operationId, receiptId, amount: 5250, quantity: 5, action: 'return' })
  for (const quantity of ['-1', '1.5', '6']) {
    expect(reviewSettlement(context, { ...draft, quantity }, operationId, today)).toMatch(/returnable quantity/)
  }
  expect(reviewSettlement(context, { ...draft, receiptId: crypto.randomUUID() }, operationId, today)).toMatch(/returnable/)
  expect(blocked({ account: context.account, view: { ...view, lots: [] } }, 'return')).toMatch(/No units/)
})

test('bill and settlement dates both roll over at midnight in India', () => {
  expect(invoiceDay(Date.parse('2026-12-17T18:29:59Z'))).toBe('2026-12-17')
  expect(invoiceDay(Date.parse('2026-12-17T18:30:00Z'))).toBe('2026-12-18')
})

test('site invoice settlement allows price credits and payments but blocks physical returns, including prompt drafts', () => {
  const matched = { account: accountsFor([{ ...one, matched: true }], [])[0], view }
  expect(blocked(matched, 'payment')).toBeUndefined()
  expect(blocked(matched, 'credit')).toBeUndefined()
  expect(blocked(matched, 'return')).toMatch(/No units/)
  const draft = { ...startSettlement(matched, 'return', today), quantity: '1', reference: 'CN-3', reason: 'Partial' }
  expect(reviewSettlement(matched, draft, operationId, today)).toMatch(/matched to site deliveries/)
})

test('AP-06 posted bills direct manual and suggested settlements to Payables', () => {
  const posted = { account: accountsFor([{ ...one, managed: true }], [])[0], view }
  for (const action of ['credit', 'payment', 'return'] as const) {
    expect(settlementRestriction(posted, action)).toMatch(/Payables/)
    const draft = startSettlement(posted, action, today)
    expect(reviewSettlement(posted, draft, operationId, today)).toMatch(/Payables/)
  }
})

test('AP-06 a price-only debit increases the amount due in the original supplier view', () => {
  const debit = { ...credit, action: 'credit' as const, debit: true as const, reason: 'Price change' }
  expect(settlementTitle(debit)).toBe('Debit note')
  expect(settlementTitle(credit)).toBe('Credit note')
  expect(accountsFor([one], [debit])[0].balance.due).toBe(11200)
})
