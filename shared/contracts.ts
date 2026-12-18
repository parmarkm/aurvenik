import { z } from 'zod'
import type { BatchAllocation } from './stock'
import type { ReceiptInfo } from './settings'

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

export type Checkout = z.infer<typeof checkoutSchema>
export type OrderItem = Checkout['items'][number]
export type SaleLine = OrderItem & Pick<Product, 'name' | 'price'>
export type Sale = {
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
