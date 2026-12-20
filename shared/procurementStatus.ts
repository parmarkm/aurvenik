import { billTotals, type BillInput, type MaterialBill } from './materialBills'
import { materialKey } from './materials'
import type { ProcurementEntry, ProcurementRecord } from './procurement'

type Rows = readonly ProcurementRecord[]
type Bills = readonly MaterialBill[]
type Order = ProcurementEntry<'order'>

export function latestSuppliers(records: Rows) {
  const profiles = new Map<string, ProcurementEntry<'supplier'>>()
  for (const record of records) {
    if (record.action !== 'supplier') continue
    const key = materialKey(record.supplier)
    if ((profiles.get(key)?.number ?? 0) < record.number) profiles.set(key, record)
  }
  return [...profiles.values()]
}

// Express both sides in thousandths of a PO unit so split grams remain exact.
function thousandths(value: number) {
  return Math.round(value * 1000)
}

function proportion(paise: number, count: number, total: number) {
  return Number((BigInt(paise) * BigInt(count) + BigInt(total) / 2n) / BigInt(total))
}

// Round cumulative shares once. Split deliveries keep exactly the agreed paise
// while actual supplier price changes stay on their own invoice.
export function orderLineShare(line: Order['lines'][number], received: number, count: number) {
  const start = thousandths(received)
  const end = start + thousandths(count)
  const full = thousandths(line.quantity)
  const share = (value: number) =>
    proportion(value, end, full) - proportion(value, start, full)
  return { amount: share(line.amount), tax: share(line.tax) }
}

function orderBalances(order: Order, bills: Bills) {
  const totals = new Map<string, { received: number; billed: number }>()
  function add(code: string, quantity: number, billed: number) {
    const row = totals.get(code) ?? { received: 0, billed: 0 }
    row.received += thousandths(quantity)
    row.billed += thousandths(billed)
    totals.set(code, row)
  }
  for (const line of order.siteReceived ?? []) add(line.code, line.quantity, line.billed)
  for (const bill of bills) {
    if (bill.orderId !== order.operationId) continue
    if (bill.matched && order.siteReceived) continue
    for (const line of bill.lines) add(line.code, line.quantity, line.quantity)
  }
  return totals
}

// Delivery limits use physical receipts. Pricing always follows the sequence
// of bills, even when a direct bill arrives before a staged invoice.
type Purpose = 'delivery' | 'billing' | 'received-unbilled'
export function remainingOrderLines(order: Order, bills: Bills, purpose: Purpose = 'delivery') {
  const totals = orderBalances(order, bills)
  return order.lines.flatMap(line => {
    const { code } = line
    const { received, billed } = totals.get(code) ?? { received: 0, billed: 0 }
    const limit = purpose === 'received-unbilled' ? received : thousandths(line.quantity)
    const quantity = (limit - (purpose === 'delivery' ? received : billed)) / 1000
    if (quantity <= 0) return []
    return [{ code, quantity, ...orderLineShare(line, billed / 1000, quantity) }]
  })
}

// Aggregate lots per code before comparing quantity, net and tax. Check full
// billed quantities even when the delivery also offsets a previous shortage.
export function compareInvoice(order: Order, bills: Bills, input: BillInput) {
  if (materialKey(order.supplier) !== materialKey(input.supplier)) return 'Choose a purchase order for this supplier.'
  const pending = remainingOrderLines(order, bills)
  const prior = orderBalances(order, bills)
  const changes = []
  for (const code of new Set(input.lines.map(line => line.code))) {
    const original = order.lines.find(line => line.code === code)
    const available = pending.find(line => line.code === code)
    if (!available || !original) return code + ' is not outstanding on this PO.'
    const lines = input.lines.filter(line => line.code === code)
    const count = lines.reduce((sum, line) => sum + line.quantity, 0)
    if (available.quantity < count) return code + ' exceeds the outstanding PO quantity of ' + available.quantity + '.'
    const { amount: subtotal, tax } = orderLineShare(original, (prior.get(code)?.billed ?? 0) / 1000, count)
    const actual = billTotals(lines)
    if (actual.subtotal !== subtotal || actual.tax !== tax) changes.push({ code, subtotal, tax, actual })
  }
  return changes
}

function closed(id: string, records: Rows) {
  return records.some(row => row.action === 'close' && row.targetId === id)
}

function ordered(id: string, records: Rows) {
  return records.some(row => row.action === 'order' && (row.indentId === id || row.quoteId === id))
}

// Ordering consumes an indent or selected quote once. Closing a partially
// fulfilled PO and returning a delivery never reopen that purchasing authority.
export function procurementStatus(record: ProcurementRecord, records: Rows, bills: Bills) {
  if (record.action === 'supplier') return record.active ? 'active' : 'inactive'
  if (record.action === 'close' || closed(record.operationId, records)) return 'closed'
  if (record.action === 'order') {
    const current = records.find(row => row.operationId === record.operationId && row.siteReceived)
    const order = current?.action === 'order' ? current : record
    if (!order.siteReceived?.length && !bills.some(bill => bill.orderId === record.operationId)) return 'open'
    return remainingOrderLines(order, bills).length ? 'partial' : 'received'
  }
  if (ordered(record.operationId, records)) return 'ordered'
  if (record.action === 'quote' && record.indentId) {
    if (closed(record.indentId, records) || ordered(record.indentId, records)) return 'closed'
  }
  return 'open'
}
