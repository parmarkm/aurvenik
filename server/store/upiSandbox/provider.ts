import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { Attempt, Reader, Writer } from './attempts'

export type Evidence = {
  reference: string; bill: string; amount: number; currency: string; at: string; actor: string
  outcome: 'confirmed' | 'failed' | 'cancelled'
}

const outcomes = pgTable('sandbox_upi_outcomes', {
  reference: text().primaryKey(), evidence: jsonb().$type<Evidence>().notNull(),
})
export const createSandboxProvider = sql`
  CREATE TABLE IF NOT EXISTS sandbox_upi_outcomes (
    reference text PRIMARY KEY, evidence jsonb NOT NULL
  )
`

export type ReadOutcome = (tx: Reader, reference: string) => Promise<Evidence | undefined>

export const providerOutcome: ReadOutcome = async (tx, reference) => {
  const [row] = await tx.select({ evidence: outcomes.evidence }).from(outcomes).where(eq(outcomes.reference, reference))
  return row?.evidence
}

export async function setSandboxOutcome(tx: Writer, attempt: Attempt, actor: string, outcome: Evidence['outcome'], now: Date) {
  const evidence: Evidence = {
    reference: attempt.id, bill: attempt.order.operationId, amount: attempt.amount, currency: attempt.currency,
    at: now.toISOString(), outcome, actor,
  }
  await tx.insert(outcomes).values({ reference: attempt.id, evidence })
  return evidence
}
