import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billReferenceKey } from '../../../shared/materialBills'
import { MaterialError, materialKey } from '../../../shared/materials'
import { latestSuppliers, procurementStatus, remainingOrderLines } from '../../../shared/procurement'
import { applicableSpec, fromLegacy } from '../../../shared/supply'
import type { SupplyBook, SupplyDelivery, SupplySpec } from '../../../shared/supply'
import { readInventory } from '../inventory'
import { readMapping } from '../workforce'
import { identity } from '../inventoryBalances'
import { tradingWindow } from '../tradingDay'

type Item = SupplyBook['items'][number]
type Reader = Pick<PgliteDatabase, 'select' | 'execute'>

function material(book: SupplyBook, code: string) {
  const item = book.items.find(row => row.code === code)
  if (!item) throw new MaterialError('Choose a material from the catalogue.', 400)
  return item
}

function checkUnits(item: Item, ...values: number[]) {
  if (item.kind === 'packaging' && values.some(n => n > 100_000_000)) {
    throw new MaterialError('Check the number of packaging units.', 400)
  }
}

export function specification(book: SupplyBook, siteId: string, spec: SupplySpec) {
  const item = material(book, spec.code)
  checkUnits(item, spec.pack, spec.reserve)
  if (spec.substitute && material(book, spec.substitute).kind !== item.kind) {
    throw new MaterialError('Choose a substitute with the same unit of measure.', 400)
  }
  const current = applicableSpec(book.entries, siteId, spec.code, spec.effective)
  if (current?.change.action === 'spec' && current.change.effective === spec.effective) {
    throw new MaterialError('There is already a specification for this material, site and date.', 409)
  }
  return { kind: item.kind, name: item.name }
}

function checkReference(book: SupplyBook, input: SupplyDelivery) {
  const supplier = materialKey(input.supplier)
  const reference = billReferenceKey(input.reference)
  const lot = billReferenceKey(input.lot)
  const duplicate = book.entries.some(({ change }) => change.action === 'delivery' && change.code === input.code
    && materialKey(change.supplier) === supplier && billReferenceKey(change.reference) === reference
    && billReferenceKey(change.lot) === lot)
  const invoiced = book.bills.some(bill => materialKey(bill.supplier) === supplier
    && billReferenceKey(bill.invoiceNumber) === reference
    && bill.lines.some(line => line.code === input.code && (!line.lot || billReferenceKey(line.lot) === lot)))
  if (duplicate || invoiced) throw new MaterialError('This supplier delivery and lot are already recorded.', 409)
}

function checkOrder(book: SupplyBook, input: SupplyDelivery, item: Item) {
  const key = materialKey(input.supplier)
  const supplier = latestSuppliers(book.procurement).find(row => materialKey(row.supplier) === key)
  if (supplier && !supplier.active) throw new MaterialError('This supplier is inactive.', 409)
  if (!input.orderId) return
  const order = book.procurement.find(row => row.operationId === input.orderId)
  if (order?.action !== 'order' || materialKey(order.supplier) !== key) {
    throw new MaterialError('Choose an existing purchase order for this supplier.', 409)
  }
  const status = procurementStatus(order, book.procurement, book.bills)
  if (status !== 'open' && status !== 'partial') throw new MaterialError('This order is closed or fully received.', 409)
  const line = remainingOrderLines(order, book.bills).find(row => row.code === input.code)
  if (!line || input.accepted > fromLegacy(line.quantity, item.kind)) {
    throw new MaterialError('Check the outstanding PO quantity for this material.', 409)
  }
}

function checkDates(input: SupplyDelivery, now: Date) {
  const today = tradingWindow(now, '00:00').day
  if (input.date > today) throw new MaterialError('A delivery cannot be dated in the future.', 400)
  if (input.accepted && input.expiry && input.expiry < today) {
    throw new MaterialError('Expired stock cannot be accepted.', 409)
  }
}

async function offset(tx: Reader, now: Date, siteId: string, item: Item, accepted: number) {
  if (!accepted) return {}
  const { balances } = await readInventory(tx, now, undefined, siteId)
  const onHand = balances.find(row => identity(row) === identity(item))?.onHand ?? 0
  const current = fromLegacy(onHand, item.kind)
  if (!Number.isSafeInteger(current + accepted)) throw new MaterialError('Stock exceeds the supported range.', 409)
  // Only bakery production can authorize consumption before delivery. An
  // outlet arrival must not satisfy a shortage reported in the bakery.
  if (current >= 0 || siteId !== (await readMapping(tx))?.bakeryId) return {}
  return { priorDeficit: Math.min(accepted, -current) }
}

export async function delivery(tx: Reader, book: SupplyBook, siteId: string, input: SupplyDelivery, now: Date) {
  const item = material(book, input.code)
  checkUnits(item, input.accepted, input.damaged)
  checkDates(input, now)
  checkReference(book, input)
  checkOrder(book, input, item)
  const spec = applicableSpec(book.entries, siteId, input.code, input.date)
  const deficit = await offset(tx, now, siteId, item, input.accepted)
  return { kind: item.kind, name: item.name, ...deficit, ...(spec ? { specId: spec.operationId } : {}) }
}
