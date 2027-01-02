import { and, eq, sql } from 'drizzle-orm'
import { bigint, integer, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'

// One immutable local request per payment. Neither a wallet credit nor a
// customer directory. A missing eligible net awaits fiscal evidence.
const requests = pgTable('member_paid_requests', {
  operation: text('operation_id').primaryKey(),
  receipt: integer('receipt_number').notNull().unique(),
  wallet: text('wallet_ref').notNull(),
  month: text('period').notNull(),
  extra: integer('extra_paise').notNull(),
  net: bigint('eligible_net', { mode: 'number' }),
  proof: text('quote_ref').notNull(),
  state: text('status').notNull(),
})

export const createRequests = sql`
  CREATE TABLE IF NOT EXISTS member_paid_requests (
    operation_id text PRIMARY KEY, receipt_number integer NOT NULL UNIQUE,
    wallet_ref text NOT NULL, period text NOT NULL,
    extra_paise integer NOT NULL CHECK (extra_paise BETWEEN 0 AND 20000),
    eligible_net bigint CHECK (eligible_net >= 0), quote_ref text NOT NULL,
    status text NOT NULL
  )
`

export async function allowanceUsed(tx: Pick<PgliteDatabase, 'select'>, wallet: string, month: string) {
  const [row] = await tx.select({ used: sql<number>`coalesce(sum(${requests.extra}),0)::integer` })
    .from(requests).where(and(eq(requests.wallet, wallet), eq(requests.month, month)))
  return row.used
}

export async function queueReward(tx: Pick<PgliteDatabase, 'insert'>, input: Omit<typeof requests.$inferInsert, 'state'>) {
  await tx.insert(requests).values({ ...input, state: input.net == null ? 'awaiting-fiscal' : 'pending' })
}
