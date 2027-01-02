import { cleared, type Reservation } from './paymentClaim'
import { and, desc, eq, isNotNull, isNull, ne, or, sql } from 'drizzle-orm'
import { bigint, jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Held } from '../../shared/holds'
import type { KitchenCancellation, KitchenTicket } from '../../shared/kitchen'
import { createAmendments, forgetAmendments, ticketLines } from './holdTickets'
import { createKitchenSteps, latestSteps } from './holdRows/progress'
import { currentInstructions, type Instructions } from './holdRows/instructions'
import { readMenu } from './products'

export type Terminal = 'discarded' | 'completed'

const holds = pgTable('counter_holds', {
  operationId: text('operation_id').primaryKey(),
  sequence: serial('sequence').notNull(),
  fingerprint: text('fingerprint').notNull(),
  state: text('state').$type<'active' | Terminal>().notNull(),
  activeLabel: text('active_label').unique(),
  held: jsonb('held').$type<Held>(),
  outlet: text(),
  cancellation: jsonb().$type<KitchenCancellation>(),
  cancelledBy: text('cancelled_by'),
  ticketLines: jsonb('ticket_lines').$type<KitchenTicket['lines']>(),
  paidKitchen: jsonb('paid_kitchen').$type<Instructions>(),
  claimId: text('claim_id'),
  claimUntil: bigint('claim_until', { mode: 'number' }),
})

const create = sql`
  CREATE TABLE IF NOT EXISTS counter_holds (
    operation_id text PRIMARY KEY,
    sequence serial NOT NULL,
    fingerprint text NOT NULL,
    state text NOT NULL CHECK (state IN ('active', 'discarded', 'completed')),
    active_label text UNIQUE,
    held jsonb,
    CHECK ((state = 'active') = (held IS NOT NULL)),
    CHECK ((state = 'active') = (active_label IS NOT NULL))
  )
`

async function captureLegacyTickets(db: PgliteDatabase) {
  await db.transaction(async tx => {
    const pending = await tx.select({ id: holds.operationId, held: holds.held }).from(holds)
      .where(and(eq(holds.state, 'active'), isNull(holds.ticketLines)))
    if (!pending.length) return
    const menu = await readMenu(tx)
    for (const { id, held } of pending) {
      const lines = held && ticketLines(held, menu)
      if (lines) await tx.update(holds).set({ ticketLines: lines }).where(eq(holds.operationId, id))
    }
  })
}

export async function createHolds(db: PgliteDatabase) {
  await db.execute(create)
  // Existing unpaid orders start without a reservation.
  await db.execute(sql`
    ALTER TABLE counter_holds
      ADD COLUMN IF NOT EXISTS claim_id text,
      ADD COLUMN IF NOT EXISTS claim_until bigint,
      ADD COLUMN IF NOT EXISTS outlet text,
      ADD COLUMN IF NOT EXISTS cancellation jsonb,
      ADD COLUMN IF NOT EXISTS cancelled_by text,
      ADD COLUMN IF NOT EXISTS paid_kitchen jsonb,
      ADD COLUMN IF NOT EXISTS ticket_lines jsonb
  `)
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS kitchen_cancellation_reference
      ON counter_holds (lower(cancellation->>'operationId')) WHERE cancellation IS NOT NULL
  `)
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS kitchen_cancellation_ticket
      ON counter_holds (outlet, sequence) WHERE cancellation IS NOT NULL
  `)
  await db.execute(createAmendments)
  await db.execute(createKitchenSteps)
  await captureLegacyTickets(db)
}

export async function find(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select({
    operationId: holds.operationId, sequence: holds.sequence, fingerprint: holds.fingerprint,
    state: holds.state, activeLabel: holds.activeLabel, held: holds.held, outlet: holds.outlet,
    ticketLines: holds.ticketLines, claimId: holds.claimId, claimUntil: holds.claimUntil,
  }).from(holds).where(eq(holds.operationId, operationId))
  return row
}

// A closed hold owns its one durable notice. Never project the operator onto the slip.
export async function findCancellation(tx: Pick<PgliteDatabase, 'select'>, key: string, outlet?: string) {
  const match = /^\d+$/.test(key) ? eq(holds.sequence, Number(key))
    : sql`lower(${holds.cancellation}->>'operationId') = ${key.toLowerCase()}`
  const site = outlet ? eq(holds.outlet, outlet) : undefined
  const [record] = await tx.select({
    orderId: holds.operationId, cancellation: holds.cancellation, actor: holds.cancelledBy, outlet: holds.outlet,
  }).from(holds).where(and(eq(holds.state, 'discarded'), isNotNull(holds.cancellation), match, site))
  return record
}

export async function list(db: PgliteDatabase) {
  const rows = await db.select({ held: holds.held }).from(holds)
    .where(eq(holds.state, 'active')).orderBy(desc(holds.sequence))
  return rows.map(row => row.held!)
}


// Keep the storage-only outlet binding outside the original replay contract.
export type HoldRecord = Omit<typeof holds.$inferSelect, 'paidKitchen' | 'outlet' | 'cancellation' | 'cancelledBy'>

export const heldOrderIds = sql`SELECT ${holds.operationId} FROM ${holds}`

export async function hasActiveLabel(tx: Pick<PgliteDatabase, 'select'>, label: string) {
  const [duplicate] = await tx.select({ id: holds.operationId }).from(holds).where(eq(holds.activeLabel, label))
  return !!duplicate
}

export async function saveHold(tx: Pick<PgliteDatabase, 'insert'>, hold: typeof holds.$inferInsert) {
  await tx.insert(holds).values(hold)
}

export async function updateHeld(tx: Pick<PgliteDatabase, 'update'>, held: Held) {
  await tx.update(holds).set({ held, ...cleared }).where(eq(holds.operationId, held.operationId))
}

export async function updateClaim(tx: Pick<PgliteDatabase, 'update'>, id: string, value: Reservation) {
  await tx.update(holds).set(value).where(eq(holds.operationId, id))
}

export async function finishHold(
  tx: Pick<PgliteDatabase, 'update'>, operationId: string, state: Terminal,
  closure?: { cancellation: KitchenCancellation; cancelledBy: string }, paidKitchen?: Instructions,
) {
  await forgetAmendments(tx, operationId)
  await tx.update(holds).set({ state, paidKitchen, activeLabel: null, held: null, ticketLines: null, ...cleared, ...closure })
    .where(eq(holds.operationId, operationId))
}

export async function kitchenSources(
  tx: Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>, outlet: string, number?: number,
) {
  const last = latestSteps(tx, outlet)
  const { operationId, sequence, held, ticketLines, paidKitchen } = holds
  const match = number === undefined ? or(isNull(last.action), ne(last.action, 'handoff')) : eq(sequence, number)
  const visible = or(and(eq(holds.state, 'active'), isNotNull(ticketLines)),
    and(eq(holds.state, 'completed'), isNotNull(paidKitchen)))
  const rows = await tx.select({ operationId, sequence, held, ticketLines, paidKitchen,
    step: { revision: last.revision, action: last.action, at: last.at },
  }).from(holds).leftJoin(last, eq(last.orderId, operationId))
    .where(and(eq(holds.outlet, outlet), visible, match)).orderBy(sequence)
  return rows.flatMap(row => {
    const instructions = row.paidKitchen ?? currentInstructions(row)
    if (!instructions) return []
    const step = row.step?.revision === instructions.revision ? row.step : undefined
    return [{ ...instructions, orderId: row.operationId, number: row.sequence, paid: !!row.paidKitchen, step }]
  })
}
