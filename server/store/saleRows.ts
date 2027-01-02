import { and, desc, eq, inArray, sql } from 'drizzle-orm'
import { date, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { dayWindow, type tradingWindow } from './tradingDay'
import type { Sale, SalesSummary } from '../../shared/contracts'
import { sumTender } from '../../shared/tender'

export type Receipt = Omit<Sale, 'number' | 'operationId'>
type StoredReceipt = Receipt & { billing?: 'cash' | 'credit' }
type Reader = Pick<PgliteDatabase, 'select'>
type Window = ReturnType<typeof tradingWindow>

const sales = pgTable('counter_sales', {
  number: serial('number').primaryKey(),
  operationId: text('operation_id').notNull().unique(),
  fingerprint: text('fingerprint').notNull(),
  businessDay: date('business_day').notNull(),
  receipt: jsonb('receipt').$type<StoredReceipt>().notNull(),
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

// Historic receipts predate Billing and always represent cash. Stock and
// demand include both kinds of fulfilment, independent of tender.
const paid = sql`${sales.receipt}->>'billing' IS DISTINCT FROM 'credit'`

function during({ start, end }: Window) {
  return sql`(${sales.receipt}->>'createdAt') >= ${start} AND (${sales.receipt}->>'createdAt') < ${end}`
}

// Only the closing adapter needs the additional fulfilment identifiers.
export async function readClosingSales(
  tx: Reader, window: Window, advances: Parameters<typeof sumTender>[0] = [], payouts: Parameters<typeof sumTender>[0] = [],
) {
  const rows = await paidRows(tx, window)
  const records = await tx.select({ id: sales.operationId }).from(sales)
    .where(and(during(window), sql`${sales.receipt}->>'billing' = 'credit'`))
  const refunds = payouts.length ? sumTender(payouts) : undefined
  return {
    ...summarize(window, rows),
    ...(refunds === null ? { refunds } : refunds && { refunds: { ...refunds, count: payouts.length } }),
    tenders: sumTender([
      ...rows.map(({ receipt }) => ({ total: receipt.total - (receipt.advance ?? 0), tender: receipt.tender })),
      ...advances,
    ]),
    advanceCollected: advances.reduce((sum, row) => sum + row.total, 0),
    advanceCount: advances.length,
    creditIds: records.map(row => row.id),
  }
}

export async function readPaidSale(tx: Reader, number: number): Promise<Sale | undefined> {
  const [row] = await tx.select().from(sales)
    .where(and(eq(sales.number, number), sql`${sales.receipt}->>'billing' IS NULL`))
  return row && readSale(row)
}

export async function orderReceipts(tx: Reader, orderIds: string[]) {
  if (!orderIds.length) return []
  return tx.select({ orderId: sales.operationId, number: sales.number }).from(sales)
    .where(inArray(sales.operationId, orderIds))
}

// Completed-sale corrections also cover direct, paid retail bills.
// The conversion reader above must still exclude every directly billed sale.
export async function readRetailSale(tx: Reader, number: number): Promise<Sale | undefined> {
  const [row] = await tx.select().from(sales).where(and(eq(sales.number, number), paid))
  return row && readSale(row)
}

const summary = {
  number: sales.number,
  createdAt: sql<string>`${sales.receipt}->>'createdAt'`,
  total: sql`${sales.receipt}->>'total'`.mapWith(Number),
}

export function readCounterReceipts(tx: Reader, day: string) {
  const ordinary = sql`${sales.receipt}->>'billing' IS NULL`
  return tx.select(summary).from(sales).where(and(ordinary, during(dayWindow(day, '00:00')))).orderBy(desc(sales.number))
}

export function readPaidHistory(db: Pick<PgliteDatabase, 'select'>) {
  // Keep the outer selection open for a caller's own filter. A caller
  // cannot replace the paid-only predicate when narrowing this history.
  const eligible = db.select().from(sales).where(paid).as('counter_sales')
  return db.select(summary).from(eligible).orderBy(desc(sales.number))
}

export async function readPaidOrders(tx: Pick<PgliteDatabase, 'select'>, ids: string[]) {
  if (!ids.length) return []
  return tx.select({
    number: sales.number,
    createdAt: sql<string>`${sales.receipt}->>'createdAt'`,
    service: sql<Sale['service']>`${sales.receipt}->>'service'`,
    lines: sql<Sale['lines']>`${sales.receipt}->'lines'`,
    total: sql`${sales.receipt}->>'total'`.mapWith(Number),
  }).from(sales).where(and(paid, inArray(sales.operationId, ids))).orderBy(desc(sales.number))
}

function readSale({ number, operationId, receipt }: typeof sales.$inferSelect): Sale {
  const result = { number, operationId, ...receipt }
  delete result.billing
  return result
}

export async function previousSale(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select().from(sales).where(eq(sales.operationId, operationId))
  return row && { fingerprint: row.fingerprint, sale: readSale(row) }
}

export async function saleExists(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select({ number: sales.number }).from(sales).where(eq(sales.operationId, operationId))
  return Boolean(row)
}

// Reserve the ordinary POS number so a fiscal issue can reference the receipt
// before its one immutable insert. Billing owns a separate document series.
export async function reserveReceiptNumber(tx: Pick<PgliteDatabase, 'execute'>) {
  const result = await tx.execute<{ number: number }>(sql`
    SELECT nextval(pg_get_serial_sequence('counter_sales', 'number'))::int AS number
  `)
  return result.rows[0].number
}

export async function insertSale(tx: Pick<PgliteDatabase, 'insert'>, sale: typeof sales.$inferInsert) {
  const [row] = await tx.insert(sales).values(sale).returning()
  if (!row) throw new Error('Missing receipt after checkout.')
  return readSale(row)
}

function paidRows(db: Reader, window: Window) {
  return db.select().from(sales).where(and(paid, during(window))).orderBy(desc(sales.number))
}

export async function readSales(db: Reader, window: Window): Promise<SalesSummary> {
  return summarize(window, await paidRows(db, window))
}

function summarize(window: Window, rows: (typeof sales.$inferSelect)[]): SalesSummary {
  const total = rows.reduce((sum, { receipt }) => sum + receipt.total, 0)
  return { day: window.day, count: rows.length, total, sales: rows.map(readSale) }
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
