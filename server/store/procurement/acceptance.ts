import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { BillInput } from '../../../shared/materialBills'
import { MaterialError, materialKey } from '../../../shared/materials'
import { compareInvoice, latestSuppliers, procurementStatus } from '../../../shared/procurement'
import { orderBills, readReceiving } from './rows'
import { checkDirectDelivery } from './deliveries'

export async function checkPurchaseOrder(tx: Pick<PgliteDatabase, 'select'>, input: BillInput) {
  const { records, entries } = await readReceiving(tx)
  checkDirectDelivery(entries, input)
  const supplierKey = materialKey(input.supplier)
  const supplier = latestSuppliers(records).find(row => materialKey(row.supplier) === supplierKey)
  if (supplier && !supplier.active) throw new MaterialError('This supplier is inactive. Review the supplier profile.', 409)
  // Direct receipts from suppliers without a profile remain valid.
  if (!input.orderId) return
  const order = records.find(row => row.operationId === input.orderId)
  if (order?.action !== 'order') throw new MaterialError('Choose an existing purchase order.', 409)
  const bills = await orderBills(tx, input.orderId)
  const status = procurementStatus(order, records, bills)
  if (status !== 'open' && status !== 'partial') throw new MaterialError('This order is closed or fully received.', 409)
  const changes = compareInvoice(order, bills, input)
  if (typeof changes === 'string') throw new MaterialError(changes, 409)
  if (!!changes.length !== !!input.varianceAccepted) {
    throw new MaterialError('Review the invoice price and tax against the current PO before accepting.', 409)
  }
}
