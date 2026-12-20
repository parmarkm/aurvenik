import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billReferenceKey, type MaterialBill } from '../../../shared/materialBills'
import { MaterialError, materialKey } from '../../../shared/materials'
import { reviewMatch, supplyTotals, type SupplyBook, type SupplyEntry, type SupplyInvoice } from '../../../shared/supply'
import { insertInvoice } from '../materialBillsRows'
import { tradingWindow } from '../tradingDay'

function invoice(book: SupplyBook, entry: SupplyEntry, change: SupplyInvoice) {
  const { supplier, invoiceDate, invoiceNumber } = change
  const { operationId, siteId, actor, at } = entry
  if (invoiceDate > tradingWindow(new Date(at), '00:00').day) {
    throw new MaterialError('An invoice cannot be dated in the future.', 400)
  }
  const { lines, orderId, differences } = reviewMatch(book, siteId, change)
  if (change.reviewed && JSON.stringify(change.reviewed) !== JSON.stringify(differences)) {
    throw new MaterialError('The expected invoice amounts changed. Review the latest differences.', 409)
  }
  if (differences.length && !change.reason) {
    throw new MaterialError('Review price and tax differences and explain acceptance.', 409)
  }
  const bill: MaterialBill = {
    operationId, supplier, invoiceDate, invoiceNumber, siteId, matched: true,
    receivedBy: actor, receivedAt: at, lines, ...supplyTotals(change.lines),
    ...(orderId ? { orderId } : {}),
    ...(differences.length ? { varianceAccepted: true } : {}),
  }
  return { bill, differences }
}

export async function match(tx: Pick<PgliteDatabase, 'insert'>, book: SupplyBook, entry: SupplyEntry, input: SupplyInvoice) {
  const { bill, differences } = invoice(book, entry, input)
  const saved = await insertInvoice(tx, {
    id: bill.operationId, supplierKey: materialKey(bill.supplier), invoiceKey: billReferenceKey(bill.invoiceNumber), bill,
  })
  if (!saved) throw new MaterialError('This supplier invoice or request already exists.', 409)
  return { bill, ...(differences.length && !input.reviewed ? { differences } : {}) }
}
