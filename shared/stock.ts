import { z } from 'zod'
import { checkoutSchema } from './contracts'

export const stockChangeSchema = z.strictObject({
  orderId: z.uuid(),
  command: z.uuid(),
  service: checkoutSchema.shape.service.optional(),
  previous: z.uuid().optional(),
  items: z.array(checkoutSchema.shape.items.element).max(100)
    .refine(items => new Set(items.map(item => item.productId)).size === items.length),
  scan: z.int().positive().max(2147483647).optional(),
})
export type StockChange = z.infer<typeof stockChangeSchema>
export type BatchAllocation = { batch: number; productId: string; quantity: number }
export type ProductStock = { ruleLocked?: boolean; bakery: number; outlet: number; batches: { number: number; outlet: number; bakery: number }[] }
export type CounterStock = Record<string, ProductStock>

export class StockError extends Error {}
