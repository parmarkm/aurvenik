import { and, eq, gte, lt, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import { isDeepStrictEqual } from 'node:util'
import { CompanyError } from '../../../shared/company'
import type { AdvanceApproval, AdvanceReceipt } from '../../../shared/advances'
import type { Reader, Writer } from './rows'

const receipts = pgTable('preorder_advances', {
  id: text('operation_id').primaryKey(),
  company: text('company_id').notNull(),
  booking: text('booking_id').notNull(),
  at: text('received_at').notNull(),
  receipt: jsonb().$type<AdvanceReceipt>().notNull(),
  approval: jsonb().$type<AdvanceApproval>().notNull(),
})

export const createAdvances = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS preorder_advances (
      operation_id text PRIMARY KEY, company_id text NOT NULL, booking_id text NOT NULL,
      received_at text NOT NULL, receipt jsonb NOT NULL, approval jsonb NOT NULL,
      CHECK (receipt->>'id' = operation_id AND receipt->>'booking' = booking_id
        AND receipt->>'at' = received_at AND (receipt->>'amount')::bigint > 0)
    );
    CREATE INDEX IF NOT EXISTS preorder_advance_booking ON preorder_advances (company_id, booking_id);
    CREATE INDEX IF NOT EXISTS preorder_advance_time ON preorder_advances (received_at);
  END $$
`

export async function bookingAdvance(tx: Reader, company: string, booking: string) {
  const [{ paid }] = await tx.select({ paid: sql<number>`coalesce(sum((receipt->>'amount')::bigint), 0)`.mapWith(Number) })
    .from(receipts).where(and(eq(receipts.company, company), eq(receipts.booking, booking)))
  if (!Number.isSafeInteger(paid)) throw new CompanyError('Review this booking’s advance total.', 400)
  return paid
}

export async function advanceHistory(tx: Pick<Reader, 'select'>, company: string, id?: string) {
  const rows = await tx.select({ receipt: receipts.receipt }).from(receipts)
    .where(and(eq(receipts.company, company), id ? eq(receipts.id, id) : undefined)).orderBy(receipts.at, receipts.id)
  return rows.map(row => row.receipt)
}

export async function repeatAdvance(tx: Reader, approval: AdvanceApproval, company: string, actor: string) {
  const [row] = await tx.select().from(receipts).where(eq(receipts.id, approval.id))
  if (!row) return
  if (row.company !== company || row.receipt.actor !== actor || !isDeepStrictEqual(row.approval, approval)) {
    throw new CompanyError('This operation already recorded a different advance.', 409)
  }
  return row.receipt
}

export async function addAdvance(tx: Writer, company: string, approval: AdvanceApproval, receipt: AdvanceReceipt) {
  await tx.insert(receipts).values({ id: receipt.id, company, booking: receipt.booking, at: receipt.at, receipt, approval })
  return receipt
}

export async function advanceCollections(tx: Pick<Reader, 'select'>, { start, end }: { start: string; end: string }) {
  const rows = await tx.select({ receipt: receipts.receipt }).from(receipts)
    .where(and(gte(receipts.at, start), lt(receipts.at, end)))
  return rows.map(({ receipt }) => ({ total: receipt.amount, tender: { [receipt.method]: receipt.amount } }))
}
