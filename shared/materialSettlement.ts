import { z } from 'zod'
import { billInputSchema, type BillLine, type MaterialBill } from './materialBills'
import { materialAmount, MaterialError } from './materials'
import { fromLegacy, toLegacy } from './materialQuantity'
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

const payment = z.strictObject({ ...details, action: z.literal('payment'), amount: amount.positive(), reason: reason.optional() })
const credit = z.strictObject({ ...details, action: z.literal('credit'), amount: amount.positive(), reason })
const returned = z.strictObject({
  ...details, action: z.literal('return'), amount: amount.nonnegative(), reason,
  receiptId: z.uuid(), quantity: materialAmount,
})

export const settlementInputSchema = z.discriminatedUnion('action', [payment, credit, returned])

// Only the Payables transaction can increase a debt or issue a measured return.
export const managedSettlementSchema = z.discriminatedUnion('action', [
  payment, credit.extend({ debit: z.literal(true).optional() }),
  returned.extend({ quantity: z.number().positive().max(100_000_000) }),
])

export type SettlementInput = z.infer<typeof managedSettlementSchema>
export type MaterialSettlement = SettlementInput & {
  payable?: true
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
    else credited += row.action === 'credit' && row.debit ? -row.amount : row.amount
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
  return Math.max(0, Math.round(remaining * 1000) / 1000)
}

// Round the cumulative proportion of the gross line once. Split returns then recover
// exactly the same paise as a single return, even for a fraction of a paisa per gram.
function share(value: number, quantity: number, total: number) {
  const units = BigInt(total)
  return Number((BigInt(value) * BigInt(quantity) + units / 2n) / units)
}

function grossShare(line: BillLine, quantity: number) {
  return share(line.amount + line.tax, quantity, line.quantity)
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

function units(line: BillLine, gramsOrCount: number) {
  const value = fromLegacy(gramsOrCount, line.kind)
  if (!Number.isSafeInteger(value) || value <= 0 || toLegacy(value, line.kind) !== gramsOrCount) {
    throw new MaterialError('Use exact milligrams or whole packaging units for this return.', 409)
  }
  return value
}

function priorReturns(line: BillLine, rows: readonly SettlementInput[], billId: string) {
  let quantity = 0, credit = 0
  for (const row of rows) {
    if (row.billId !== billId || row.action !== 'return' || row.receiptId !== line.receiptId) continue
    quantity += units(line, row.quantity)
    credit += row.amount
  }
  return { quantity, credit }
}

// One delivery may have several invoices. Allocate against this invoice's portion only.
// Legacy credits rounded gross once. Carry the actual credited tax remainder forward.
export function returnParts(line: BillLine, quantity: number, rows: readonly SettlementInput[], bill: MaterialBill) {
  const total = units(line, line.quantity)
  const prior = priorReturns(line, rows, bill.operationId)
  const next = prior.quantity + units(line, quantity)
  if (next > total) throw new MaterialError('Return exceeds the remaining invoiced quantity for this lot.', 409)
  const priorNet = share(line.amount, prior.quantity, total)
  const priorTax = prior.credit - priorNet
  if (priorTax < 0 || priorTax > line.tax) throw new MaterialError('Review earlier credit allocations before returning stock.', 409)
  const net = share(line.amount, next, total) - priorNet
  const tax = Math.max(0, share(line.tax, next, total) - priorTax)
  if (net + tax > availableCredit(bill, rows)) {
    throw new MaterialError('Return exceeds the remaining credit for this invoice.', 409)
  }
  return { net, tax }
}

function validateBalance(bill: MaterialBill, rows: MaterialSettlement[], entry: MaterialSettlement) {
  const balance = billBalance(bill, rows)
  if (entry.action === 'payment' && entry.amount > balance.due) {
    throw new MaterialError('Payment exceeds the outstanding balance. Refresh the bill.', 409)
  }
  if (entry.action === 'credit' && !entry.debit && entry.amount > availableCredit(bill, rows)) {
    throw new MaterialError('Total credits cannot exceed the adjusted bill. Refresh the bill.', 409)
  }
  const next = billBalance(bill, [...rows, entry])
  if (!Object.values(next).every(Number.isSafeInteger) || !Number.isSafeInteger(bill.total - next.credited)) {
    throw new MaterialError('The settlement exceeds the supported balance.', 409)
  }
}

export function checkSettlement(
  bill: MaterialBill, rows: MaterialSettlement[], entry: MaterialSettlement, view?: InventoryView,
) {
  validateBalance(bill, rows, entry)
  if (entry.action !== 'return') return
  if (bill.matched && !entry.payable) {
    throw new MaterialError('Use Books → Payables to return stock matched to site deliveries.', 409)
  }
  const line = bill.lines.find(item => item.receiptId === entry.receiptId)
  if (!line) throw new MaterialError('Choose a delivery line on this bill.', 400)
  if (!view || entry.quantity > returnableQuantity(view, entry.receiptId)) {
    throw new MaterialError('This lot has less unheld stock than requested. Refresh Materials.', 409)
  }
  const parts = entry.payable && returnParts(line, entry.quantity, rows, bill)
  const credit = parts ? parts.net + parts.tax : returnCredit(line, entry.quantity, rows, bill)
  if (entry.amount !== credit) throw new MaterialError('Review the tax-inclusive return credit and try again.', 409)
  return line
}
