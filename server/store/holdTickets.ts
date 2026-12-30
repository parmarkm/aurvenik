import { HoldError, type HoldInput, type Held } from '../../shared/holds'
import { eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { KitchenAmendment, KitchenTicket } from '../../shared/kitchen'
import type { MenuData } from '../../shared/products'

type TicketSource = {
  held: Held | null
  state: string
  ticketLines: KitchenTicket['lines'] | null
  sequence: number
}

// A changed menu cannot establish what a cashier saw at the time of the hold.
export function ticketLines(input: HoldInput, menu: MenuData): KitchenTicket['lines'] | null {
  if (input.menuRevision !== menu.revision) return null
  const names = new Map(menu.products.filter(p => p.active).map(p => [p.id, p.name]))
  const lines = []
  for (const { productId, quantity } of input.items) {
    const name = names.get(productId)
    if (!name) return null
    lines.push({ name, quantity })
  }
  return lines
}

export function kitchenTicket(row: TicketSource | undefined): KitchenTicket {
  if (!row?.held || row.state !== 'active') {
    throw new HoldError('This order is no longer on hold. Check the held orders list.', 409)
  }
  if (!row.ticketLines) {
    throw new HoldError('Ticket unavailable for this older order because the menu changed. Review the order.', 409)
  }
  const { label, service, createdAt } = row.held
  return { number: row.sequence, label, service, createdAt, lines: row.ticketLines }
}

// Keep the operation key after close, but erase the recoverable order and slip.
const amendments = pgTable('counter_hold_amendments', {
  operationId: text('operation_id').primaryKey(),
  orderId: text('order_id').notNull(),
  fingerprint: text().notNull(),
  revision: integer(),
  slip: jsonb().$type<KitchenAmendment>(),
  result: jsonb().$type<Held>(),
})

export const createAmendments = sql`
  CREATE TABLE IF NOT EXISTS counter_hold_amendments (
    operation_id text PRIMARY KEY, order_id text NOT NULL, fingerprint text NOT NULL,
    revision integer, slip jsonb, result jsonb, UNIQUE (order_id, revision)
  )
`

type Reader = Pick<PgliteDatabase, 'select'>

export async function readTicket(tx: Reader, orderId: string, source: TicketSource | undefined) {
  const ticket = kitchenTicket(source)
  if (!source?.held?.revision) return ticket
  const rows = await tx.select({ slip: amendments.slip }).from(amendments)
    .where(eq(amendments.orderId, orderId)).orderBy(amendments.revision)
  return { ...ticket, amendments: rows.flatMap(row => row.slip ?? []) }
}

// A cancellation supersedes the original and every saved revision. Do not
// substitute a current menu or publish a review when its last slip is missing.
export async function cancellationTicket(tx: Reader, row: TicketSource) {
  if (!row.held) throw new HoldError('This order is no longer on hold.', 409)
  const { operationId, items, revision = 0 } = row.held
  const ticket = await readTicket(tx, operationId, row)
  const latest = ticket.amendments?.at(-1)
  const lines = latest?.lines ?? ticket.lines
  if (ticket.number <= 0 || (latest?.revision ?? 0) !== revision || !lines.length ||
      lines.length !== items.length || lines.some((line, index) => line.quantity !== items[index].quantity)) {
    throw new HoldError('Reconcile the original kitchen ticket before cancelling.', 409)
  }
  return { ticket, revision }
}

export async function recoverAmendment(tx: Reader, operationId: string, fingerprint: string) {
  const [saved] = await tx.select().from(amendments).where(eq(amendments.operationId, operationId))
  if (!saved) return
  if (saved.fingerprint !== fingerprint || !saved.result) {
    throw new HoldError('This amendment ID was already used. Check the current ticket.', 409)
  }
  return saved.result
}

export function saveAmendment(
  tx: Pick<PgliteDatabase, 'insert'>, operationId: string, fingerprint: string, result: Held, slip?: KitchenAmendment,
) {
  return tx.insert(amendments).values({ operationId, fingerprint, orderId: result.operationId, revision: slip?.revision, slip, result })
}

export function forgetAmendments(tx: Pick<PgliteDatabase, 'update'>, orderId: string) {
  return tx.update(amendments).set({ result: null, slip: null }).where(eq(amendments.orderId, orderId))
}
