import { expect, test } from 'vitest'
import { billTotals, type MaterialBill } from '../materialBills'
import type { MaterialSettlement } from '../materialSettlement'
import type { ProcurementEntry } from '../procurement'
import { prepareSuppliers, supplierOptions } from './suppliers'

const today = '2026-12-18'
const code = 'ING-0001'
const metadata = (number: number) => ({
  operationId: crypto.randomUUID(), actor: 'Owner', createdAt: today + 'T04:00:00Z', number,
})
const city: ProcurementEntry<'supplier'> = {
  ...metadata(1), action: 'supplier', supplier: 'City Mill', active: true, leadDays: 2, creditDays: 30, creditLimit: 50000,
}
const other = { ...city, ...metadata(2), supplier: 'Other Foods', creditDays: 0, leadDays: 0 }
const line = { code, quantity: 1000, amount: 10000, tax: 500 }
const quote: ProcurementEntry<'quote'> = {
  ...metadata(3), action: 'quote', supplier: city.supplier, lines: [line], reference: 'CM100', date: today,
}
const order: ProcurementEntry<'order'> = {
  ...metadata(4), action: 'order', supplier: city.supplier, lines: [line], quoteId: quote.operationId,
}
const signed = { actor: 'Owner', at: city.createdAt, date: today, supplier: city.supplier, invoiceNumber: 'INV1' }

function invoice(supplier: string, amount: number, quantity = 1000): MaterialBill {
  const lines = [{ ...line, amount, quantity, kind: 'ingredient' as const, receiptId: crypto.randomUUID(), name: 'Wheat flour' }]
  return {
    operationId: crypto.randomUUID(), invoiceNumber: 'INV1', supplier, invoiceDate: today, lines, ...billTotals(lines),
    receivedAt: city.createdAt, receivedBy: 'Owner',
  }
}

test('aggregate invoice lots once, scale tax with price, ignore inactive and unregistered suppliers', () => {
  const bill = invoice('city   MILL', 10001, 700)
  bill.lines.push(...invoice(bill.supplier, 1500, 300).lines)
  const bills = [{ ...bill, ...billTotals(bill.lines) }, invoice('Legacy', 100), invoice(other.supplier, 9000)]
  const procurement = [other, { ...other, ...metadata(8), active: false }, city]
  const book = { procurement, bills, settlements: [] }
  const get = prepareSuppliers(book, today)
  const options = get(code, 500)
  expect(options).toHaveLength(1)
  expect(options[0]).toMatchObject({
    supplier: city.supplier, cost: 6251, source: 'invoice', asOf: today, basisQuantity: 1000,
    outstanding: 12501, availableCredit: 37499, eligibleCredit: true,
  })
  expect(get(code, 500)).toEqual(options)
  expect(get('PKG-0001', 1)).toEqual([])
  expect(get(code, 0)).toEqual([])
  expect(get(code, 0.75)).toEqual([])
})

test('only a current open quotation wins over a historical invoice', () => {
  const older = { ...quote, ...metadata(1), date: '2026-12-06', reference: 'OLD' }
  const base = { bills: [invoice(city.supplier, 1000)], settlements: [] }
  const current = supplierOptions({ ...base, procurement: [older, city, quote] }, code, 2000, today)
  expect(current[0]).toMatchObject({ source: 'quote', reference: 'CM100', cost: 21000, basisQuantity: 1000 })
  const closed = { ...metadata(6), action: 'close' as const, reason: 'Withdrawn', targetId: quote.operationId }
  const expired = { ...older, validUntil: '2026-12-17' }
  for (const procurement of [[city, expired], [city, quote, closed], [city, quote, order]]) {
    expect(supplierOptions({ ...base, procurement }, code, 1000, today)[0]).toMatchObject({ source: 'invoice', cost: 1500 })
  }
})

test('validity includes today but excludes future quotes and quotes for spent or closed indents', () => {
  const indent: ProcurementEntry<'indent'> = { ...metadata(2), action: 'indent', lines: [line] }
  const linked = { ...quote, indentId: indent.operationId, validUntil: today }
  const future = { ...quote, ...metadata(6), date: '2026-12-20' }
  const procurement = [city, indent, linked, future]
  const base = { bills: [], settlements: [], procurement }
  expect(supplierOptions(base, code, 1000, today)[0]).toMatchObject({ asOf: today })
  const closed = { ...metadata(7), action: 'close' as const, reason: 'Withdrawn', targetId: indent.operationId }
  const consumed = { ...order, quoteId: undefined, indentId: indent.operationId }
  for (const row of [closed, consumed]) {
    expect(supplierOptions({ ...base, procurement: [...procurement, row] }, code, 1000, today)).toEqual([])
  }
})

test('an invoice received later for an older date does not displace a newer unit rate', () => {
  const previous = { ...invoice(city.supplier, 1), invoiceDate: '2026-12-17', receivedAt: '2026-12-18T05:45:00Z' }
  const latest = { ...invoice(city.supplier, 1500), invoiceNumber: 'Latest invoice' }
  const base = { procurement: [city], bills: [previous, latest], settlements: [] }
  expect(supplierOptions(base, code, 1000, today)[0]).toMatchObject({ reference: latest.invoiceNumber, cost: 2000 })
})

test('with a deadline prioritize known timely delivery and distinguish late from unknown lead time', () => {
  const unknown = { ...city, ...metadata(8), leadDays: undefined, supplier: 'Unknown lead' }
  const procurement = [unknown, other, city]
  const bills = procurement.map(({ supplier }, i) => invoice(supplier, [1000, 2000, 500][i]))
  const rank = prepareSuppliers({ bills, procurement, settlements: [] }, today)
  const onTime = rank(code, 1000, 1)
  expect(onTime.map(row => row.supplier)).toEqual([other.supplier, unknown.supplier, city.supplier])
  expect(onTime.map(row => row.late)).toEqual([false, false, true])
  expect(rank(code, 1000, 2)[0].supplier).toBe(city.supplier)
  expect(rank(code, 1000)[0].supplier).toBe(city.supplier)
})

test('prefer sufficient credit at equal cost, never infer eligibility from an unknown limit', () => {
  const bills = [invoice(city.supplier, 10000), invoice(other.supplier, 10000)]
  const base = { settlements: [], bills }
  const options = supplierOptions({ ...base, procurement: [other, city] }, code, 1000, today)
  expect(options.map(o => [o.supplier, o.eligibleCredit])).toEqual([[city.supplier, true], [other.supplier, false]])
  const profile = { ...city, creditLimit: undefined }
  const [result] = supplierOptions({ ...base, procurement: [profile] }, code, 1000, today)
  expect(result).toMatchObject({ creditDays: 30, availableCredit: undefined, eligibleCredit: false })
})

test('deduct open PO residuals and all unpaid invoices, never apply unrelated invoice credits', () => {
  const partial = { ...invoice(city.supplier, 6000, 500), orderId: order.operationId }
  const previous = { ...invoice(city.supplier, 4000), invoiceNumber: 'Paid' }
  const payment: MaterialSettlement = {
    ...signed, action: 'payment', billId: previous.operationId, operationId: crypto.randomUUID(), amount: 4500, reference: 'P1',
  }
  const credit: MaterialSettlement = {
    ...payment, action: 'credit', reason: 'Adjustment', operationId: crypto.randomUUID(), amount: 2000, reference: 'C1',
  }
  const base = { bills: [partial, previous], settlements: [payment, credit] }
  const profile = { ...city, creditLimit: 22250 }
  const procurement = [profile, order, { ...quote, ...metadata(9), reference: 'New' }]
  const rank = prepareSuppliers({ ...base, procurement }, today)
  expect(rank(code, 1000)[0]).toMatchObject({
    committed: 5250, outstanding: 6500, availableCredit: 10500, eligibleCredit: true,
  })
  expect(rank(code, 1001)[0].eligibleCredit).toBe(false)
  const closed = { ...metadata(10), action: 'close' as const, reason: 'Cancelled', targetId: order.operationId }
  expect(supplierOptions({ ...base, procurement: [...procurement, closed] }, code, 1001, today)[0])
    .toMatchObject({ committed: 0, availableCredit: 15750, eligibleCredit: true })
})

test('PUR-03 preserve credit for unbilled receipts even when the remaining order is cancelled', () => {
  const unbilled = { ...order, siteReceived: [{ code, quantity: 400, billed: 0 }] }
  const close = { ...metadata(10), action: 'close' as const, reason: 'Cancelled', targetId: order.operationId }
  const base = { bills: [], settlements: [], procurement: [city, { ...quote, ...metadata(9) }, unbilled] }
  const open = supplierOptions(base, code, 100, today)
  expect(open[0]).toMatchObject({ committed: 10500, availableCredit: 39500 })
  const closed = supplierOptions({ ...base, procurement: [...base.procurement, close] }, code, 100, today)
  expect(closed[0]).toMatchObject({ committed: 4200, availableCredit: 45800 })
})

test('supplier cost from a fraction of a gram stays exact across split delivery lines', () => {
  const bill = invoice(city.supplier, 10, 0.125)
  bill.lines.push(...invoice(city.supplier, 15, 0.375).lines)
  const bills: MaterialBill[] = [{ ...bill, matched: true, ...billTotals(bill.lines) }]
  const options = prepareSuppliers({ procurement: [city], bills, settlements: [] }, today)(code, 2)
  expect(options[0]).toMatchObject({ cost: 4100, basisQuantity: 0.5 })
})
