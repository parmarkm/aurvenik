import { expect, test } from 'vitest'
import type { BillInput, MaterialBill } from '../../../shared/materialBills'
import {
  compareInvoice, orderLineShare, procurementStatus, remainingOrderLines, type ProcurementEntry,
} from '../../../shared/procurement'
import type { SupplyDelivery, SupplyEntry } from '../../../shared/supply'
import { checkDirectDelivery, withDeliveries } from './deliveries'

const supplier = 'City Mill'
const code = 'ING-0001'
const day = '2026-12-18'
const line = { code, quantity: 2, amount: 101, tax: 5 }
const order: ProcurementEntry<'order'> = {
  operationId: 'po', action: 'order', supplier, lines: [line], actor: 'owner', createdAt: day, number: 1,
}
const delivery: SupplyDelivery = {
  action: 'delivery', orderId: 'po', supplier, code, lot: 'A1', reference: 'D1', date: day, accepted: 1000, damaged: 10,
  reason: 'Leak',
}
const first: SupplyEntry = {
  actor: 'baker', siteId: 'bakery', revision: 0, at: day, operationId: 'd1', kind: 'ingredient', change: delivery,
}
const input: BillInput = {
  operationId: 'b1', orderId: 'po', supplier: 'City   MILL', invoiceNumber: 'FM-1', invoiceDate: day,
  lines: [{ code, quantity: 1, amount: 51, tax: 3, lot: 'B' }],
}
const direct: MaterialBill = {
  ...input, receivedBy: 'owner', receivedAt: day, subtotal: 51, tax: 3, total: 54,
  lines: [{ ...input.lines[0], kind: 'ingredient', receiptId: 'd2', name: 'Flour' }],
}
const invoice: SupplyEntry = { ...first, operationId: 'b2', change: {
  action: 'invoice', supplier, invoiceDate: day, invoiceNumber: 'FM-2',
  lines: [{ receiptId: 'd1', quantity: 1000, base: 50, discount: 0, freight: 0, cgst: 1, sgst: 1, igst: 0, cess: 0 }],
} }

function latest(entries: SupplyEntry[], source = order) {
  const [result] = withDeliveries([source], entries)
  if (result.action !== 'order') throw Error('Missing PO')
  return result
}

test('PUR-02 partial delivery consumes authority before billing. Mixed paths allocate each paisa once', () => {
  const current = latest([first])
  const second = { code, quantity: 1, amount: 50, tax: 2 }
  expect(procurementStatus(order, [current], [])).toBe('partial')
  expect(remainingOrderLines(current, [])).toEqual([{ code, quantity: 1, amount: 51, tax: 3 }])
  expect(compareInvoice(current, [], input)).toEqual([])
  expect(compareInvoice(current, [], { ...input, lines: [line] })).toContain('exceeds')
  expect(remainingOrderLines(current, [direct])).toEqual([])
  expect(remainingOrderLines(current, [direct], 'billing')).toEqual([second])
  expect(procurementStatus(current, [current], [direct])).toBe('received')
  const billed = latest([first, invoice])
  expect(remainingOrderLines(billed, [], 'billing')).toEqual([second])
  expect(remainingOrderLines(billed, [direct], 'received-unbilled')).toEqual([])
  expect(remainingOrderLines(billed, [{ ...direct, matched: true }])).toEqual([second])
})

test('PUR-03 a direct invoice cannot receive the same staged stock again by omitting the PO or lot', () => {
  expect(() => checkDirectDelivery([first], input)).not.toThrow()
  const attempt = (lot?: string) => () => checkDirectDelivery([first], {
    ...input, orderId: undefined, lines: [{ ...line, lot }],
  })
  expect(attempt()).toThrow(/unbilled/)
  expect(attempt('a 1')).toThrow(/unbilled/)
  expect(() => checkDirectDelivery([first], { ...input, operationId: first.operationId })).toThrow(/already/)
  expect(() => checkDirectDelivery([{ ...first, change: { ...delivery, accepted: 0 } }], input)).not.toThrow()
  const duplicate = { ...input, invoiceNumber: 'D 1', lines: [{ ...line, lot: 'A1' }] }
  expect(() => checkDirectDelivery([first, invoice], duplicate)).toThrow(/already received/)
  expect(() => checkDirectDelivery([first, invoice], { ...duplicate, invoiceNumber: 'D2' })).not.toThrow()
})

test('PUR-02 aggregate only accepted units across sites, keep milligrams and piece counts exact', () => {
  const other = { ...first, operationId: 'd2', siteId: 'cafe', change: { ...delivery, accepted: 999 } }
  const partial = latest([first, other])
  expect(partial.siteReceived).toEqual([{ code, quantity: 1.999, billed: 0 }])
  expect(remainingOrderLines(partial, [])[0].quantity).toBe(0.001)
  const packaging = { ...first, kind: 'packaging' as const, change: { ...delivery, accepted: 1 } }
  expect(remainingOrderLines(latest([packaging]), [])[0].quantity).toBe(1)
})

test('PUR-04 cumulative shares stay exact from 1 mg up to the maximum legacy PO quantity', () => {
  for (const quantity of [1, 7, 9999, 100_000_000]) {
    const row = { code, quantity, amount: 999_999_999_999, tax: 555_555_555_555 }
    const parts = [0.001, 0.333, 0.333, quantity - 0.668, 0.001]
    let billed = 0
    let amount = 0
    let tax = 0
    for (const part of parts) {
      const share = orderLineShare(row, billed, part)
      amount += share.amount
      tax += share.tax
      billed += part
    }
    expect({ amount, tax }).toEqual({ amount: row.amount, tax: row.tax })
  }
})
