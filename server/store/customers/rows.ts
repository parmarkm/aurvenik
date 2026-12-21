import { createHash } from 'node:crypto'
import { and, desc, eq, gt, notExists, sql } from 'drizzle-orm'
import { alias, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import { CustomerError, type Customer, type CustomerInput, type CustomerProof } from '../../../shared/customers'
import type { Access, Reader, Writer } from './access'

const events = pgTable('customer_events', {
  operationId: text('operation_id').primaryKey(),
  customerId: text('customer_id').notNull(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  actor: text().notNull(),
  action: text().notNull(),
  fingerprint: text().notNull(),
  challengeId: text('challenge_id').unique(),
  result: jsonb().$type<Customer>().notNull(),
})

export const createEvents = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS customer_events (
      operation_id text PRIMARY KEY, customer_id text NOT NULL, company_id text NOT NULL,
      revision integer NOT NULL CHECK (revision > 0), actor text NOT NULL,
      action text NOT NULL CHECK (action IN ('create','edit','permissions','verify')),
      fingerprint text NOT NULL, challenge_id text UNIQUE, result jsonb NOT NULL,
      UNIQUE (customer_id, revision),
      CHECK (result->>'id' = customer_id AND result->>'companyId' = company_id),
      CHECK ((result->>'revision')::int = revision AND result->>'actor' = actor),
      CHECK ((action = 'verify') = (challenge_id IS NOT NULL))
    );
    CREATE INDEX IF NOT EXISTS customer_by_phone ON customer_events (company_id, (result#>>'{profile,phone}'));
  END $$
`

export const lockEvents = sql`LOCK TABLE customer_events IN SHARE ROW EXCLUSIVE MODE`

export async function current(tx: Reader, companyId: string, id: string) {
  const filters = and(eq(events.companyId, companyId), eq(events.customerId, id))
  const [row] = await tx.select({ profile: events.result }).from(events)
    .where(filters).orderBy(desc(events.revision)).limit(1)
  return row?.profile
}

// Query only a current matching phone. The same phone on a superseded profile
// cannot discover the original customer, even after it is assigned to someone else.
export async function byPhone(tx: Reader, companyId: string, phone: string) {
  const newer = alias(events, 'newer')
  const superseded = tx.select({ revision: newer.revision }).from(newer)
    .where(and(eq(newer.customerId, events.customerId), gt(newer.revision, events.revision)))
  const [row] = await tx.select({ profile: events.result }).from(events).where(and(
    eq(events.companyId, companyId), sql`${events.result}#>>'{profile,phone}' = ${phone}`, notExists(superseded),
  )).limit(1)
  return row?.profile
}

type Command = CustomerInput | CustomerProof

// Hash the normalized command in schema order. No second copy of the contact details.
function fingerprint(input: Command) {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex')
}

export async function replay(tx: Reader, access: Access, input: Command) {
  const [prior] = await tx.select().from(events).where(eq(events.operationId, input.operationId))
  if (!prior) return
  if (prior.actor !== access.actor || prior.companyId !== access.companyId || prior.fingerprint !== fingerprint(input)) {
    throw new CustomerError('This approval belongs to another change or operator.', 409)
  }
  return prior.result
}

function action(previous: Customer | undefined, input: Command, result: Customer) {
  if ('challengeId' in input) return 'verify'
  if (!previous) return 'create'
  const { campaign, contact } = result.profile
  return previous.profile.campaign !== campaign || previous.profile.contact !== contact ? 'permissions' : 'edit'
}

export async function append(tx: Writer, previous: Customer | undefined, input: Command, result: Customer) {
  const { actor, id: customerId, revision, companyId } = result
  const row = {
    operationId: input.operationId, customerId, revision, actor, companyId, result,
    action: action(previous, input, result), fingerprint: fingerprint(input),
    challengeId: 'challengeId' in input ? input.challengeId : null,
  }
  const [saved] = await tx.insert(events).values(row).onConflictDoNothing().returning({ result: events.result })
  if (!saved) throw new CustomerError('Customer approval has already been used. Review the current profile.', 409)
  return saved.result
}
