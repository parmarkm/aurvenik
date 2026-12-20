import { z } from 'zod'
import { billInputSchema, type BillLine, type MaterialBill } from './materialBills'
import { materialAmount } from './materials'
import type { InventoryView } from './inventory'

const reason = z.string().trim().normalize().min(1).max(200)
  .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u).regex(/[\p{L}\p{N}]/u)
const amount = z.int().max(200_000_000_000_000)
const details = {
  operationId: z.uuid(),
  billId: z.uuid(),
  reference: billInputSchema.shape.invoiceNumber,
  date: z.iso.date(),
}

export const settlementInputSchema = z.discriminatedUnion('action', [
  z.strictObject({ ...details, action: z.literal('payment'), amount: amount.positive(), reason: reason.optional() }),
  z.strictObject({ ...details, action: z.literal('credit'), amount: amount.positive(), reason }),
  z.strictObject({
    ...details, action: z.literal('return'), amount: amount.nonnegative(), reason,
    receiptId: z.uuid(), quantity: materialAmount,
  }),
])

export type SettlementInput = z.infer<typeof settlementInputSchema>
export type MaterialSettlement = SettlementInput & {
  actor: string
  at: string
  supplier: string
  invoiceNumber: string
}

export function billBalance(bill: MaterialBill, rows: readonly SettlementInput[]) {
  let paid = 0
  let credited = 0
  for (const row of rows) {
    if (row.billId !== bill.operationId) continue
    if (row.action === 'payment') paid += row.amount
    else credited += row.amount
  }
  const balance = bill.total - credited - paid
  return { paid, credited, due: Math.max(0, balance), credit: Math.max(0, -balance) }
}

export function availableCredit(bill: MaterialBill, rows: readonly SettlementInput[]) {
  return Math.max(0, bill.total - billBalance(bill, rows).credited)
}

// Expired stock can go back to its supplier. Stock held for review cannot leave twice.
export function returnableQuantity(view: InventoryView, receiptId: string) {
  const lot = view.lots?.find(row => row.receiptId === receiptId)
  if (!lot) return 0
  let remaining = lot.remaining
  for (const row of view.reviews) {
    if (row.status !== 'pending') continue
    for (const pick of row.heldPicks ?? []) {
      if (pick.receiptId === receiptId) remaining -= pick.quantity
    }
  }
  return Math.max(0, remaining)
}

// Round the cumulative proportion of the gross line once. Split returns then recover
// exactly the same paise as a single return, even for a fraction of a paisa per gram.
function grossShare(line: BillLine, quantity: number) {
  const units = BigInt(line.quantity)
  const gross = BigInt(line.amount + line.tax)
  return Number((gross * BigInt(quantity) + units / 2n) / units)
}

export function returnCredit(line: BillLine, quantity: number, rows: readonly SettlementInput[], bill?: MaterialBill) {
  // Site deliveries can be shared by several invoices. They have no legacy return allocation.
  if (bill?.matched || !Number.isSafeInteger(line.quantity)) return 0
  if (!Number.isSafeInteger(quantity) || quantity <= 0) return 0
  let prior = 0
  for (const row of rows) {
    if (row.action === 'return' && row.receiptId === line.receiptId) prior += row.quantity
  }
  if (prior + quantity > line.quantity) return 0
  const share = grossShare(line, prior + quantity) - grossShare(line, prior)
  return bill ? Math.min(share, availableCredit(bill, rows)) : share
}
