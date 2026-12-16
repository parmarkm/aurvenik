import { createHash } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { BatchError, type BatchPlan } from '../../shared/batches'
import { barcodeSchema, type MenuData } from '../../shared/products'
import { purchaseSchema, type PurchaseInput } from '../../shared/purchases'
import { plans } from './batches'
import { readMenu } from './products'
import { tradingWindow } from './tradingDay'

type Row = typeof plans.$inferSelect
type Purchase = NonNullable<BatchPlan['purchase']>

function validate(input: PurchaseInput, actor: string) {
  if (!actor.trim()) throw new BatchError('Choose a receiving account.', 400)
  const parsed = purchaseSchema.safeParse(input)
  if (!parsed.success) throw new BatchError('Check the item, lot, quantity and dates on the delivery.', 400)
  return parsed.data
}

function checkDates(input: PurchaseInput, now: Date) {
  // Product dates use the outlet calendar, even while yesterday's trading day is open.
  const today = tradingWindow(now, '00:00').day
  if (input.manufactured > today) throw new BatchError('Manufacture cannot be in the future.', 400)
  if (input.expiry < today) throw new BatchError('This lot has expired. Keep it off sale.', 409)
}

function purchasedItem(input: PurchaseInput, menu: MenuData) {
  if (menu.revision !== input.menuRevision) throw new BatchError('The menu changed. Review this delivery again.', 409)
  const item = menu.products.find(product => product.id === input.productId)
  if (!item?.active || item.stockMode !== 'purchased') {
    throw new BatchError('Choose an active purchased item.', 409)
  }
  const barcode = barcodeSchema.safeParse(item.barcode)
  if (!barcode.success) throw new BatchError('Assign a valid barcode before receiving this item.', 409)
  return { name: item.name, barcode: barcode.data }
}

// The supplier lot arrives directly at the outlet. No bakery dispatch or recipe consumption occurs.
function snapshot(input: PurchaseInput, name: string, purchase: Purchase): Row['snapshot'] {
  const { operationId, productId, menuRevision, quantity, manufactured, expiry } = input
  const days = (Date.parse(expiry) - Date.parse(manufactured)) / 86_400_000
  return {
    productId, name, menuRevision, recipeRevision: 0, ingredients: [], quantity, manufactured, expiry, days, purchase,
    output: { quantity, manufactured, expiry },
    receipts: [{ operationId, quantity, receivedAt: purchase.receivedAt }],
  }
}

function replay(row: Row, input: PurchaseInput, fingerprint: string): BatchPlan {
  const { name, purchase } = row.snapshot
  if (!purchase || row.fingerprint !== fingerprint) throw new BatchError('This receipt ID was already used.', 409)
  // Later waste reports can change the live batch. Replay only the original delivery.
  return { number: row.number, operationId: row.operationId, ...snapshot(input, name, purchase) }
}

export function purchaseStore(db: PgliteDatabase, clock: () => Date) {
  async function receive(command: PurchaseInput, actor: string): Promise<BatchPlan> {
    const input = validate(command, actor)
    const { operationId, lot } = input
    const fingerprint = createHash('sha256').update(JSON.stringify(['purchase', actor, input])).digest('hex')
    return db.transaction(async tx => {
      const [prior] = await tx.select().from(plans).where(eq(plans.operationId, operationId))
      if (prior) return replay(prior, input, fingerprint)
      const now = clock()
      checkDates(input, now)
      const { name, barcode } = purchasedItem(input, await readMenu(tx))
      const purchase = { lot, barcode, receivedAt: now.toISOString(), receivedBy: actor }
      const value = snapshot(input, name, purchase)
      const [saved] = await tx.insert(plans).values({ operationId, fingerprint, snapshot: value })
        .returning({ number: plans.number })
      return { number: saved.number, operationId, ...value }
    })
  }
  return { receive }
}
