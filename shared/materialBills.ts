import { z } from 'zod'
import { materialAmount, materialKey } from './materials'
import type { MaterialKind } from './inventory'
import { materialCodeSchema } from './materialCatalog'

function label(limit: number) {
  return z.string().regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u)
    .trim().normalize().overwrite(value => value.replace(/\s+/gu, ' ')).max(limit).regex(/[\p{L}\p{N}]/u)
}

// Keep punctuation and leading zeros. "IN-001" and "IN/001" can describe different invoices.
export function billReferenceKey(value: string) {
  return materialKey(value).replace(/\s+/gu, '')
}

// Each line records the supplier's net amount and tax in paise, never a rounded rate per gram.
const money = z.int().max(1_000_000_000_000)
export const billLineSchema = z.strictObject({
  code: materialCodeSchema,
  quantity: materialAmount,
  amount: money.positive(),
  tax: money.nonnegative(),
  lot: label(64).optional(),
  expiry: z.iso.date().optional(),
})

const lines = z.array(billLineSchema).min(1).max(100).refine(items => {
  const keys = items.map(row => row.code + ':' + billReferenceKey(row.lot ?? ''))
  return new Set(keys).size === keys.length
}, 'Combine quantities for the same item and lot.')

export const billInputSchema = z.strictObject({
  orderId: z.uuid().optional(),
  varianceAccepted: z.literal(true).optional(),
  operationId: z.uuid(),
  supplier: label(120),
  invoiceNumber: label(64),
  invoiceDate: z.iso.date(),
  lines,
}).refine(input => !input.varianceAccepted || !!input.orderId, 'A price variance requires a purchase order.')

export type BillInput = z.infer<typeof billInputSchema>
export type BillLine = BillInput['lines'][number] & {
  name: string; kind: MaterialKind; receiptId: string; priorDeficit?: number; hsn?: string; gtin?: string
}

export type MaterialBill = Omit<BillInput, 'lines'> & ReturnType<typeof billTotals> & {
  managed?: true
  matched?: true
  siteId?: string
  receivedAt: string
  receivedBy: string
  lines: BillLine[]
}

// The line and money bounds keep every possible submitted total within safe integers.
export function billTotals(lines: BillInput['lines']) {
  const subtotal = lines.reduce((sum, line) => sum + line.amount, 0)
  const tax = lines.reduce((sum, line) => sum + line.tax, 0)
  return { subtotal, tax, total: subtotal + tax }
}
