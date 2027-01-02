import { z } from 'zod'
import { customerRefSchema, privacyNotice } from './customers'
import type { BatchAllocation } from './stock'
import type { ReceiptInfo } from './settings'
import { tenderSchema, type TenderAllocation } from './tender'

// All prices and totals are integer paise.
export type Product = { id: string; name: string; category: string; price: number }

export const checkoutSchema = z.strictObject({
  operationId: z.uuid(),
  claimId: z.uuid().optional(),
  cartCommand: z.uuid().optional(),
  menuRevision: z.int().min(0).optional(),
  service: z.enum(['Dine in', 'Takeaway']),
  items: z.array(z.strictObject({
    productId: z.string().min(1).max(64),
    quantity: z.int().min(1).max(99),
  })).min(1).max(100).refine(
    items => new Set(items.map(item => item.productId)).size === items.length,
    'Each product should appear once.',
  ),
})

// Claims and holds use the original cart schema. Only the cash confirmation
// and its exact retry can carry an opaque reference to a reviewed profile.
export const cashCheckoutSchema = checkoutSchema.extend({ customer: customerRefSchema.optional() })

// Keep the previous schema for pending sale recovery. An approved link is
// carried only on final cash submission and never on the editable order.
export const reviewReference = z.string().regex(/^[a-f0-9]{64}$/).optional()
const memberPayment = z.strictObject({
  reviewRef: z.uuid(), quoteRef: reviewReference.unwrap(), holdRevision: z.int().nonnegative().optional(),
}).optional()
export const checkoutReviewSchema = checkoutSchema.extend({ member: memberPayment, reviewRef: reviewReference, tender: tenderSchema.optional() })

export const paymentSchema = cashCheckoutSchema.extend({
  member: memberPayment,
  reviewRef: reviewReference,
  tender: tenderSchema.optional(),
  linkConsent: z.literal(privacyNotice.notice).optional(),
}).refine(input => !input.linkConsent || !!input.customer)

export type Checkout = z.infer<typeof paymentSchema>
export type OrderItem = Checkout['items'][number]
export type SaleLine = OrderItem & Pick<Product, 'name' | 'price'> & { discount?: number }
// Public print facts for approved POS issues. A receipt carries neither the
// billing record nor its customer, source rule evidence or journal.
export type FiscalReceipt = {
  number: string
  kind: 'invoice' | 'supply'
  date: string
  legalName: string
  gstin: string
  location: string
  stateCode: string
  supplierAddress: string
  fssai: string
  policyRevision: number
  base: number
  tax: { cgst: number; sgst: number; utgst: number; igst: number; cess: number }
  lines: {
    productId: string
    code: string
    supply: 'goods' | 'restaurant'
    treatment: 'taxable' | 'nil' | 'exempt'
    gstBps: number
    cessBps: number
    base: number
  }[]
}

export type Sale = {
  membership?: {
    maskedCard: string
    wallet: 'primary' | 'family'
    rateBps: number
    original: number
    saving: number
    lifetime: number
    extra: number
  }
  advance?: number
  tender?: TenderAllocation
  fiscal?: FiscalReceipt
  batches?: BatchAllocation[]
  receiptInfo?: ReceiptInfo
  operationId: string
  number: number
  createdAt: string
  service: Checkout['service']
  lines: SaleLine[]
  total: number
}
export type DailyTotal = { day: string; total: number; count: number }
export type SalesSummary = DailyTotal & { sales: Sale[] }
