import { z } from 'zod'
import { billInputSchema, billLineSchema } from './materialBills'

export { compareInvoice, latestSuppliers, orderLineShare, procurementStatus, remainingOrderLines } from './procurementStatus'
export { procurementConflict } from './procurementRules'

function field(limit: number) {
  return z.string().trim().normalize().min(1).max(limit)
    .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u, 'Use one line of text.')
    .regex(/[\p{L}\p{N}]/u, 'Enter a letter or number.')
}

const common = { operationId: z.uuid(), notes: field(400).optional() }
const supplier = billInputSchema.shape.supplier
const supplierProfile = z.strictObject({
  ...common, action: z.literal('supplier'), supplier, active: z.boolean(), previousId: z.uuid().optional(),
  contact: field(120).optional(),
  phone: field(32).regex(/^[+\d(). -]*\d[\d(). -]*$/, 'Check the phone number.').optional(),
  email: z.email().max(254).optional(),
  gstin: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{15}$/, 'Enter a 15-character GSTIN.').optional(),
  address: field(240).optional(),
  leadDays: z.int().min(0).max(365).optional(),
  creditDays: z.int().min(0).max(365).optional(),
  creditLimit: z.int().min(0).max(200_000_000_000_000).optional(),
})

export const supplierDetailsSchema = supplierProfile.omit({
  supplier: true, operationId: true, previousId: true, action: true,
}).partial()
export type SupplierDetails = z.infer<typeof supplierDetailsSchema>

function distinct(lines: { code: string }[]) {
  return new Set(lines.map(line => line.code)).size === lines.length
}

const unique = 'Use one line per material.'
const required = billLineSchema.pick({ code: true, quantity: true })
const priced = billLineSchema.omit({ lot: true, expiry: true })
const neededBy = z.iso.date().optional()

const indent = z.strictObject({
  ...common, action: z.literal('indent'), neededBy,
  lines: z.array(required).min(1).max(100).refine(distinct, unique),
})

const terms = {
  ...common, supplier, indentId: z.uuid().optional(),
  lines: z.array(priced).min(1).max(100).refine(distinct, unique),
}
const quote = z.strictObject({
  ...terms, action: z.literal('quote'), reference: billInputSchema.shape.invoiceNumber,
  date: z.iso.date(), validUntil: z.iso.date().optional(),
}).refine(row => !row.validUntil || row.validUntil >= row.date, {
  path: ['validUntil'], message: 'Validity must include the quotation date.',
})
const order = z.strictObject({ ...terms, action: z.literal('order'), neededBy, quoteId: z.uuid().optional() })
const close = z.strictObject({ operationId: z.uuid(), action: z.literal('close'), targetId: z.uuid(), reason: field(200) })

export const procurementSchema = z.discriminatedUnion('action', [supplierProfile, indent, quote, order, close])
export type ProcurementInput = z.infer<typeof procurementSchema>
export type ProcurementRecord = ProcurementInput & {
  actor: string
  createdAt: string
  number: number
  // Read-only totals in PO units. A site delivery consumes authority before billing.
  siteReceived?: { code: string; quantity: number; billed: number }[]
}
export type ProcurementEntry<A extends ProcurementInput['action']> = Extract<ProcurementRecord, { action: A }>
