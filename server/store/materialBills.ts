import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { readInventory } from './inventory'
import { bills, readMaterialBills } from './materialBillsRows'
import { offsetDeficits } from './materialLots'
import {
  billInputSchema, billReferenceKey, billTotals, type BillInput, type MaterialBill,
} from '../../shared/materialBills'
import type { MaterialItem } from '../../shared/materialCatalog'
import { MaterialError, materialKey } from '../../shared/materials'
import { write } from './activity/context'
import { readMaterialCatalog } from './materialCatalog'
import { receipts } from './materials'
import { tradingWindow } from './tradingDay'
import { checkPurchaseOrder } from './procurement/acceptance'
import { lockProcurement } from './procurement/rows'

export { createMaterialBills, readMaterialBills } from './materialBillsRows'

function validate(input: BillInput, actor: string) {
  if (!actor.trim()) throw new MaterialError('Choose a receiving account.', 400)
  const parsed = billInputSchema.safeParse(input)
  if (!parsed.success) throw new MaterialError('Check supplier, invoice, dates, distinct lots and whole quantities.', 400)
  return parsed.data
}

function checkDates(input: BillInput, now: Date) {
  const today = tradingWindow(now, '00:00').day
  if (input.invoiceDate > today) throw new MaterialError('The invoice date cannot be in the future.', 400)
  const expired = input.lines.find(line => line.expiry && line.expiry < today)
  if (expired) throw new MaterialError(expired.code + ' has expired. Check the delivery before receiving.', 409)
}

// Compare the operator's original command, excluding all server-assigned values.
function intent({ orderId, varianceAccepted, supplier, invoiceNumber, invoiceDate, lines }: BillInput) {
  return [orderId, varianceAccepted, supplier, invoiceNumber, invoiceDate, lines.map(({ code, quantity, amount, tax, lot, expiry }) =>
    [code, quantity, amount, tax, lot, expiry])]
}

function replay(bill: MaterialBill, input: BillInput, actor: string) {
  if (actor !== bill.receivedBy || !isDeepStrictEqual(intent(bill), intent(input))) {
    throw new MaterialError('This bill request was already used for a different delivery.', 409)
  }
  return bill
}

function snapshot(input: BillInput, actor: string, now: Date, items: MaterialItem[]): MaterialBill {
  const catalog = new Map(items.map(item => [item.code, item]))
  const lines = input.lines.map(line => {
    const item = catalog.get(line.code)
    if (!item) throw new MaterialError(line.code + ' is unknown. Check the item code in Materials.', 400)
    const { name, kind, hsn, gtin } = item
    return { ...line, kind, name, receiptId: randomUUID(), ...(hsn && { hsn }), ...(gtin && { gtin }) }
  })
  return { ...input, lines, ...billTotals(lines), receivedBy: actor, receivedAt: now.toISOString() }
}

function stockEntries({ lines, operationId: billId, receivedAt, receivedBy }: MaterialBill) {
  return lines.map(({ receiptId, name, kind, quantity }) => ({
    id: receiptId,
    receipt: { operationId: receiptId, billId, kind, name, quantity, receivedAt, receivedBy },
  }))
}

async function post(tx: Pick<PgliteDatabase, 'insert'>, bill: MaterialBill) {
  const row = {
    id: bill.operationId, supplierKey: materialKey(bill.supplier), invoiceKey: billReferenceKey(bill.invoiceNumber), bill,
  }
  const [saved] = await tx.insert(bills).values(row).onConflictDoNothing().returning({ id: bills.id })
  if (!saved) throw new MaterialError('This supplier invoice has already been received. Check the saved bill.', 409)
  await tx.insert(receipts).values(stockEntries(bill))
  return bill
}

export function materialBillsStore(db: PgliteDatabase, clock: () => Date) {
  async function receive(command: BillInput, actor: string) {
    const input = validate(command, actor)
    return write(db, async tx => {
      await tx.execute(lockProcurement)
      const [prior] = await tx.select().from(bills).where(eq(bills.id, input.operationId))
      if (prior) return replay(prior.bill, input, actor)
      const now = clock()
      checkDates(input, now)
      await checkPurchaseOrder(tx, input)
      const bill = snapshot(input, actor, now, await readMaterialCatalog(tx))
      const { balances } = await readInventory(tx, now)
      return post(tx, { ...bill, lines: offsetDeficits(bill.lines, balances) })
    })
  }
  return { read: () => readMaterialBills(db), receive }
}
