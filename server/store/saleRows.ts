import { desc, sql } from 'drizzle-orm'
import { date, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Sale } from '../../shared/contracts'

export type Receipt = Omit<Sale, 'number' | 'operationId'>

export const sales = pgTable('counter_sales', {
  number: serial('number').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  fingerprint: text('fingerprint').notNull(),
  businessDay: date('business_day').notNull(),
  receipt: jsonb('receipt').$type<Receipt>().notNull(),
})

export const createSales = sql`
  CREATE TABLE IF NOT EXISTS counter_sales (
    number serial PRIMARY KEY,
    operation_id text NOT NULL UNIQUE,
    fingerprint text NOT NULL,
    business_day date NOT NULL,
    receipt jsonb NOT NULL
  )
`

export function readPaidHistory(db: Pick<PgliteDatabase, 'select'>) {
  return db.select({
    number: sales.number,
    createdAt: sql<string>`${sales.receipt}->>'createdAt'`,
    total: sql`${sales.receipt}->>'total'`.mapWith(Number),
  }).from(sales).orderBy(desc(sales.number))
}
