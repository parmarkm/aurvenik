import { billReferenceKey, type BillLine } from '../materialBills'
import { MaterialError, materialKey } from '../materials'
import { latestSuppliers } from '../procurement'
import { supplyTotals, toLegacy } from './quantities'
import type { MatchLine, SupplyBook, SupplyEntry, SupplyInvoice } from './types'
import { orderDifferences, specDifferences } from './variance'

function checkInvoice(book: SupplyBook, invoice: SupplyInvoice) {
  const key = materialKey(invoice.supplier)
  const supplier = latestSuppliers(book.procurement).find(row => materialKey(row.supplier) === key)
  if (supplier && !supplier.active) throw new MaterialError('This supplier is inactive. Review the supplier profile.', 409)
  if (supplier?.gstin && invoice.gstin && supplier.gstin !== invoice.gstin) {
    throw new MaterialError('Check the GSTIN against the supplier profile.', 409)
  }
  const ref = billReferenceKey(invoice.invoiceNumber)
  if (book.bills.some(row => materialKey(row.supplier) === key && billReferenceKey(row.invoiceNumber) === ref)) {
    throw new MaterialError('This supplier invoice already exists.', 409)
  }
  if (!invoice.lines.length || new Set(invoice.lines.map(row => row.receiptId)).size !== invoice.lines.length) {
    throw new MaterialError('Select at least one delivery and use each delivery only once.', 409)
  }
}

function specification(book: SupplyBook, entry: SupplyEntry, code: string) {
  if (!entry.specId) return
  const version = book.entries.find(row => row.operationId === entry.specId && row.siteId === entry.siteId)
  if (version?.change.action !== 'spec' || version.change.code !== code) {
    throw new MaterialError('Check the saved delivery specification.', 409)
  }
  return version.change
}

function receipt(book: SupplyBook, site: string, supplier: string, input: MatchLine) {
  const entry = book.entries.find(row => row.operationId === input.receiptId && row.siteId === site)
  const lot = book.lots.find(row => row.receiptId === input.receiptId && row.siteId === site)
  if (entry?.change.action !== 'delivery' || !lot || lot.code !== entry.change.code) {
    throw new MaterialError('Choose an accepted delivery lot at this site.', 409)
  }
  const delivery = entry.change
  if (materialKey(supplier) !== materialKey(delivery.supplier)) {
    throw new MaterialError('Check the invoice supplier against the delivery.', 409)
  }
  // Stock can already have been consumed or expired. Neither changes the billable amount.
  if (!Number.isSafeInteger(input.quantity) || input.quantity <= 0
    || input.quantity > lot.unbilled || lot.unbilled > delivery.accepted) {
    throw new MaterialError(delivery.code + ' exceeds the unbilled delivery quantity.', 409)
  }
  return { entry, delivery, billed: delivery.accepted - lot.unbilled }
}

function matchLine(book: SupplyBook, site: string, supplier: string, input: MatchLine) {
  const { entry, delivery, billed } = receipt(book, site, supplier, input)
  const { code, lot, expiry, orderId } = delivery
  const item = book.items.find(row => row.code === code)
  if (!item || (entry.kind && item.kind !== entry.kind)) throw new MaterialError('Check the delivered material.', 409)
  const spec = specification(book, entry, code)
  const hsn = spec?.hsn ?? item.hsn
  const { subtotal, tax } = supplyTotals([input])
  const line: BillLine = {
    receiptId: input.receiptId, code, lot, name: entry.name ?? item.name, kind: item.kind,
    quantity: toLegacy(input.quantity, item.kind), amount: subtotal, tax,
    ...(expiry ? { expiry } : {}), ...(hsn ? { hsn } : {}), ...(item.gtin ? { gtin: item.gtin } : {}),
  }
  const changes = !orderId && spec ? specDifferences(line, spec, billed) : []
  return { line, orderId, changes }
}

export function reviewMatch(book: SupplyBook, siteId: string, invoice: SupplyInvoice) {
  checkInvoice(book, invoice)
  const matches = invoice.lines.map(row => matchLine(book, siteId, invoice.supplier, row))
  const orderId = matches[0].orderId
  if (matches.some(row => row.orderId !== orderId)) {
    throw new MaterialError('Use deliveries from one PO or only deliveries without a PO.', 409)
  }
  const lines = matches.map(row => row.line)
  const differences = orderId
    ? orderDifferences(book, orderId, invoice.supplier, lines)
    : matches.flatMap(row => row.changes)
  return { lines, differences, ...(orderId ? { orderId } : {}) }
}
