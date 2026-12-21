import { desc, eq, inArray, sql } from 'drizzle-orm'
import { date, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { tradingWindow } from './tradingDay'
import type { Sale, SalesSummary } from '../../shared/contracts'

export type Receipt = Omit<Sale, 'number' | 'operationId'>

const sales = pgTable('counter_sales', {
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

export async function readPaidOrders(tx: Pick<PgliteDatabase, 'select'>, ids: string[]) {
  if (!ids.length) return []
  return tx.select({
    number: sales.number,
    createdAt: sql<string>`${sales.receipt}->>'createdAt'`,
    service: sql<Sale['service']>`${sales.receipt}->>'service'`,
    lines: sql<Sale['lines']>`${sales.receipt}->'lines'`,
    total: sql`${sales.receipt}->>'total'`.mapWith(Number),
  }).from(sales).where(inArray(sales.operationId, ids)).orderBy(desc(sales.number))
}

function readSale({ number, operationId, receipt }: typeof sales.$inferSelect): Sale {
  return { number, operationId, ...receipt }
}

export async function previousSale(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select().from(sales).where(eq(sales.operationId, operationId))
  return row && { fingerprint: row.fingerprint, sale: readSale(row) }
}

export async function saleExists(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select({ number: sales.number }).from(sales).where(eq(sales.operationId, operationId))
  return Boolean(row)
}

export async function insertSale(tx: Pick<PgliteDatabase, 'insert'>, sale: typeof sales.$inferInsert) {
  const [row] = await tx.insert(sales).values(sale).returning()
  if (!row) throw new Error('Missing receipt after checkout.')
  return readSale(row)
}

export async function readSales(db: Pick<PgliteDatabase, 'select'>, { day, start, end }: ReturnType<typeof tradingWindow>): Promise<SalesSummary> {
  const rows = await db.select().from(sales)
    .where(sql`(${sales.receipt}->>'createdAt') >= ${start} AND (${sales.receipt}->>'createdAt') < ${end}`)
    .orderBy(desc(sales.number))
  const total = rows.reduce((sum, { receipt }) => sum + receipt.total, 0)
  return { day, count: rows.length, total, sales: rows.map(readSale) }
}

export const hasSales = sql`EXISTS (SELECT FROM ${sales})`

export const soldQuantities = sql`(
  SELECT business_day, (part->>'batch')::int AS batch, (part->>'quantity')::int AS quantity
  FROM ${sales} CROSS JOIN LATERAL jsonb_array_elements(receipt->'batches') part
)`

type PaidUnits = { day: string; quantity: number; productId: string }

export async function productSales(tx: Pick<PgliteDatabase, 'execute'>, today: string) {
  const first = await tx.execute<{ day: string | null }>(sql`
    SELECT min(business_day)::text AS day FROM ${sales} WHERE business_day <= ${today}::date
  `)
  const daily = await tx.execute<PaidUnits>(sql`
    SELECT business_day::text AS day, item->>'productId' AS "productId",
      sum((item->>'quantity')::int)::int AS quantity
    FROM ${sales} sale
      CROSS JOIN LATERAL jsonb_array_elements(sale.receipt->'lines') item
    WHERE business_day BETWEEN ${today}::date - INTERVAL '2 years' AND ${today}::date
    GROUP BY business_day, item->>'productId' ORDER BY business_day, "productId"
  `)
  return { firstTradingDay: first.rows[0]?.day ?? undefined, rows: daily.rows }
}
