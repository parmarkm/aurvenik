import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { heldOrderIds } from './holdRows'
import { and, desc, eq, ne, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { BatchAllocation, StockChange } from '../../shared/stock'

export type StockClaim = { batch: number; quantity: number; position: number }

type Payment = { claimId: string; claimUntil: number }
type Snapshot = StockChange & { payment?: Payment; claims?: StockClaim[]; owner?: string; updatedAt?: string }

const stockOrders = pgTable('counter_stock_orders', {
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

export type StockOrder = typeof stockOrders.$inferSelect
type Read = Pick<PgliteDatabase, 'select'>
type Update = Pick<PgliteDatabase, 'update'>

export async function readStockOrders(tx: Read): Promise<StockOrder[]> {
  return tx.select().from(stockOrders)
}

export async function readAllocations(db: Read) {
  return db.select({ orderId: stockOrders.orderId, state: stockOrders.state, allocation: stockOrders.allocation })
    .from(stockOrders).where(ne(stockOrders.state, 'cancelled'))
}

export async function findStockOrder(tx: Read, id: string) {
  const [record] = await tx.select().from(stockOrders).where(eq(stockOrders.orderId, id))
  return record
}

export async function closeReservation(tx: Update, orderId: string, state: 'sold' | 'cancelled') {
  await tx.update(stockOrders).set({ state }).where(eq(stockOrders.orderId, orderId))
}

export async function storeReservation(
  tx: Pick<PgliteDatabase, 'insert'>, orderId: string, value: Pick<StockOrder, 'change' | 'allocation'>,
) {
  await tx.insert(stockOrders).values({ orderId, state: 'open', ...value })
    .onConflictDoUpdate({ target: stockOrders.orderId, set: value })
}

export async function editCart(tx: Update, orderId: string, change: Snapshot, state?: 'cancelled' | 'open') {
  await tx.update(stockOrders).set({ change, state }).where(eq(stockOrders.orderId, orderId))
}

export async function openCarts(db: Read, { username, admin }: { username: string; admin: boolean }, id?: string) {
  return db.select({ cart: stockOrders }).from(stockOrders)
    .where(and(
      eq(stockOrders.state, 'open'), sql`${stockOrders.orderId} NOT IN (${heldOrderIds})`,
      sql`${stockOrders.orderId} NOT LIKE 'billing/%'`,
      sql`jsonb_array_length(${stockOrders.change}->'items') > 0`,
      admin ? undefined : sql`${stockOrders.change}->>'owner' = ${username}`,
      id ? eq(stockOrders.orderId, id) : undefined,
    )).orderBy(desc(sql`${stockOrders.change}->>'updatedAt'`), stockOrders.orderId)
}

// The activity trigger is generated as PostgreSQL function text during installation.
// Only order IDs and allocations are projected. No operator data is interpolated.
export const activityAllocations = '(SELECT order_id, allocation FROM counter_stock_orders)'
