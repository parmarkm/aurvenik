import { sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { BatchAllocation, StockChange } from '../../shared/stock'

export type StockClaim = { batch: number; quantity: number; position: number }

type Payment = { claimId: string; claimUntil: number }
type Snapshot = StockChange & { payment?: Payment; claims?: StockClaim[]; owner?: string; updatedAt?: string }

export const stockOrders = pgTable('counter_stock_orders', {
  orderId: text('order_id').primaryKey(),
  state: text('state').$type<'open' | 'sold' | 'cancelled'>().notNull(),
  change: jsonb('change').$type<Snapshot>().notNull(),
  allocation: jsonb('allocation').$type<BatchAllocation[]>().notNull(),
})

export const createStock = sql`
  CREATE TABLE IF NOT EXISTS counter_stock_orders (
    order_id text PRIMARY KEY,
    state text NOT NULL,
    change jsonb NOT NULL,
    allocation jsonb NOT NULL
  )
`
