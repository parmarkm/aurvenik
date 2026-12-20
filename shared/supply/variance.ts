import { billTotals, type BillLine } from '../materialBills'
import { MaterialError, materialKey } from '../materials'
import { orderLineShare, remainingOrderLines } from '../procurement'
import { fromLegacy, toLegacy } from './quantities'
import type { SupplyBook, SupplySpec } from './types'

function money(paise: bigint) {
  return '₹' + paise / 100n + '.' + String(paise % 100n).padStart(2, '0')
}

function difference(label: string, expected: bigint, actual: number) {
  if (expected === BigInt(actual)) return []
  return [label + ' expected ' + money(expected) + ', invoiced ' + money(BigInt(actual)) + '.']
}

function rounded(numerator: bigint, denominator: number) {
  const divisor = BigInt(denominator)
  return (numerator + divisor / 2n) / divisor
}

// A receipt keeps its original purchase defaults through later price updates.
export function specDifferences(line: BillLine, spec: SupplySpec, billed: number) {
  const label = line.code + ' lot ' + line.lot
  const changes: string[] = []
  if (spec.packPrice !== undefined) {
    const price = BigInt(spec.packPrice)
    const end = billed + fromLegacy(line.quantity, line.kind)
    const cost = (quantity: number) => rounded(BigInt(quantity) * price, spec.pack)
    changes.push(...difference(label + ' net', cost(end) - cost(billed), line.amount))
  }
  if (spec.taxBps !== undefined) {
    const tax = rounded(BigInt(line.amount) * BigInt(spec.taxBps), 10000)
    changes.push(...difference(label + ' tax', tax, line.tax))
  }
  return changes
}

// Compare commercial shares in invoice order. The physical PO may be fully
// received or closed while its deliveries are still awaiting invoices.
export function orderDifferences(book: SupplyBook, orderId: string, supplier: string, lines: BillLine[]) {
  const order = book.procurement.find(row => row.operationId === orderId)
  if (order?.action !== 'order' || materialKey(order.supplier) !== materialKey(supplier)) {
    throw new MaterialError('Check the delivery purchase order and supplier.', 409)
  }
  const pending = remainingOrderLines(order, book.bills, 'billing')
  return [...new Set(lines.map(row => row.code))].flatMap(code => {
    const source = order.lines.find(row => row.code === code)
    const current = lines.filter(row => row.code === code)
    const { kind } = current[0]
    const balance = pending.find(row => row.code === code)
    const count = quantity(current)
    if (!source || !balance || count > fromLegacy(balance.quantity, kind)) {
      throw new MaterialError(code + ' exceeds the PO quantity remaining for billing.', 409)
    }
    const share = orderLineShare(source, source.quantity - balance.quantity, toLegacy(count, kind))
    const actual = billTotals(current)
    return [...difference(code + ' PO net', BigInt(share.amount), actual.subtotal),
      ...difference(code + ' PO tax', BigInt(share.tax), actual.tax)]
  })
}

function quantity(lines: BillLine[]) {
  return lines.reduce((total, row) => total + fromLegacy(row.quantity, row.kind), 0)
}
