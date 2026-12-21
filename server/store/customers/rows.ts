import { createHash } from 'node:crypto'
import { and, desc, eq, gt, notExists, sql } from 'drizzle-orm'
import { alias, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import {
  CustomerError, type Customer, type CustomerInput, type CustomerPermissions, type CustomerProof, type privacyNotice,
} from '../../../shared/customers'
import type { Access, Reader, Writer } from './access'

type Erased = Pick<Customer, 'actor' | 'companyId' | 'id' | 'revision'> & { erased: true }
type Notice = { version: typeof privacyNotice.notice; adult: true }

const events = pgTable('customer_events', {
  operationId: text('operation_id').primaryKey(),
  customerId: text('customer_id').notNull(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  actor: text().notNull(),
  action: text().notNull(),
  fingerprint: text().notNull(),
  challengeId: text('challenge_id').unique(),
  result: jsonb().$type<Customer | Erased>().notNull(),
  notice: jsonb().$type<Notice>(),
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
    ALTER TABLE customer_events ADD COLUMN IF NOT EXISTS notice jsonb;
    CREATE INDEX IF NOT EXISTS customer_by_phone ON customer_events (company_id, (result#>>'{profile,phone}'));
  END $$
`

export const lockEvents = sql`LOCK TABLE customer_events IN SHARE ROW EXCLUSIVE MODE`

// Check the pending disclosure after the security log enters the database queue.
// This query only reads a revision and never loads contact or order details.
export async function activeRevision(tx: Reader, companyId: string, id: string) {
  const [row] = await tx.select({ revision: events.revision }).from(events).where(and(
    eq(events.companyId, companyId), eq(events.customerId, id), sql`${events.result} ? 'profile'`,
  )).orderBy(desc(events.revision)).limit(1)
  return row?.revision
}

// Read the latest revision first, even when it is an erasure marker. A
// marker must never cause a search to fall back to a previous snapshot.
function profile(rows: { result: Customer | Erased }[]) {
  const [live] = rows.filter((row): row is { result: Customer } => 'profile' in row.result)
  return live?.result
}

export async function current(tx: Reader, companyId: string, id: string) {
  const filters = and(eq(events.companyId, companyId), eq(events.customerId, id))
  const rows = await tx.select({ result: events.result }).from(events)
    .where(filters).orderBy(desc(events.revision)).limit(1)
  return profile(rows)
}

// Query only a current matching phone. The same phone on a superseded profile
// cannot discover the original customer, even after it is assigned to someone else.
export async function byPhone(tx: Reader, companyId: string, phone: string) {
  const newer = alias(events, 'newer')
  const superseded = tx.select({ revision: newer.revision }).from(newer)
    .where(and(eq(newer.customerId, events.customerId), gt(newer.revision, events.revision)))
  const rows = await tx.select({ result: events.result }).from(events).where(and(
    eq(events.companyId, companyId), sql`${events.result}#>>'{profile,phone}' = ${phone}`, notExists(superseded),
  )).limit(1)
  return profile(rows)
}

export type Command = CustomerInput | CustomerProof | CustomerPermissions

// Hash the normalized command in schema order. No second copy of the contact details.
function fingerprint(input: Command, notice?: Notice) {
  return createHash('sha256').update(JSON.stringify(notice ? [input, notice] : input)).digest('hex')
}

export async function replay(tx: Reader, access: Access, input: Command, notice?: Notice) {
  const [prior] = await tx.select().from(events).where(eq(events.operationId, input.operationId))
  if (!prior) return
  if ('erased' in prior.result || prior.actor !== access.actor || prior.companyId !== access.companyId ||
      prior.fingerprint !== fingerprint(input, notice)) {
    throw new CustomerError('This approval belongs to another change or operator.', 409)
  }
  return prior.result
}

function action(previous: Customer | undefined, input: Command, result: Customer) {
  if ('challengeId' in input) return 'verify'
  if ('contact' in input) return 'permissions'
  if (!previous) return 'create'
  const { campaign, contact } = result.profile
  return previous.profile.campaign !== campaign || previous.profile.contact !== contact ? 'permissions' : 'edit'
}

export async function append(tx: Writer, previous: Customer | undefined, input: Command, result: Customer, notice?: Notice) {
  const { actor, id: customerId, revision, companyId } = result
  const row = {
    operationId: input.operationId, customerId, revision, actor, companyId, result,
    action: action(previous, input, result), fingerprint: fingerprint(input, notice), notice,
    challengeId: 'challengeId' in input ? input.challengeId : null,
  }
  const [saved] = await tx.insert(events).values(row).onConflictDoNothing().returning({ result: events.result })
  if (!saved || 'erased' in saved.result) {
    throw new CustomerError('Customer approval has already been used. Review the current profile.', 409)
  }
  return saved.result
}

export async function usedApproval(tx: Reader, operationId: string) {
  const rows = await tx.select({ id: events.operationId }).from(events).where(eq(events.operationId, operationId))
  return rows.length !== 0
}

// Preserve the opaque keys used by paid sales and anti-replay checks. An allow-list
// removes even superseded details, unknown optional fields and phone-derived hashes.
export async function redactProfiles(tx: Writer, companyId: string, id: string) {
  await tx.execute(sql`
    UPDATE customer_events
    SET result = jsonb_build_object('id', customer_id, 'companyId', company_id, 'actor', actor,
      'revision', revision, 'erased', true), fingerprint = 'erased'
    WHERE company_id = ${companyId} AND customer_id = ${id}
  `)
}
