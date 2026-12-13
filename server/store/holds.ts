import { createHash } from 'node:crypto'
import { desc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, serial, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { HoldError, holdInputSchema, holdKey, type Held, type HoldInput } from '../../shared/holds'
import type { MenuData } from '../../shared/products'
import { readMenu } from './products'

type Terminal = 'discarded' | 'completed'
type Transaction = Pick<PgliteDatabase, 'select' | 'update'>
type SaleExists = (tx: Transaction, operationId: string) => Promise<boolean>
type Clock = () => Date

const holds = pgTable('counter_holds', {
  operationId: text('operation_id').primaryKey(),
  sequence: serial('sequence').notNull(),
  fingerprint: text('fingerprint').notNull(),
  state: text('state').$type<'active' | Terminal>().notNull(),
  activeLabel: text('active_label').unique(),
  held: jsonb('held').$type<Held>(),
})

export const createHolds = sql`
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

function fingerprint({ label, items, service, menuRevision }: HoldInput) {
  const cart = items.map(({ productId, quantity }) => [productId, quantity] as const)
    .sort(([a], [b]) => a.localeCompare(b, 'en'))
  const payload = JSON.stringify([label, service, menuRevision, cart])
  return createHash('sha256').update(payload).digest('hex')
}

async function list(db: PgliteDatabase) {
  const rows = await db.select({ held: holds.held }).from(holds)
    .where(eq(holds.state, 'active')).orderBy(desc(holds.sequence))
  return rows.map(row => row.held!)
}

async function find(tx: Transaction, operationId: string) {
  const [row] = await tx.select().from(holds).where(eq(holds.operationId, operationId))
  return row
}

function replay(row: typeof holds.$inferSelect, key: string) {
  if (!row.held) throw closed(row.state)
  if (row.fingerprint !== key) {
    throw new HoldError('This order is already on hold. Open the saved order to continue.', 409)
  }
  return row.held
}

function closed(state: string) {
  return new HoldError(state === 'discarded'
    ? 'This order was discarded. Start a new order.'
    : 'This order was already paid. Check Sales for the receipt.', 409)
}

function checkMenu(input: HoldInput, menu: MenuData) {
  if (input.menuRevision !== menu.revision) {
    throw new HoldError('The menu changed. Refresh the menu and review the order.', 409)
  }
  const active = new Set(menu.products.filter(p => p.active).map(p => p.id))
  if (input.items.some(item => !active.has(item.productId))) {
    throw new HoldError('Remove unavailable items before holding the order.', 409)
  }
}

async function hold(db: PgliteDatabase, input: HoldInput, clock: Clock, sold: SaleExists) {
  const parsed = holdInputSchema.safeParse(input)
  if (!parsed.success) throw new HoldError('Check the order name, items and quantities.', 400)
  const data = parsed.data
  const { operationId } = data
  const key = fingerprint(data)
  const activeLabel = holdKey(data.label)
  // One serialized PGlite transaction checks both the sales and hold ledgers.
  return db.transaction(async tx => {
    const prior = await find(tx, operationId)
    if (prior) return replay(prior, key)
    if (await sold(tx, operationId)) throw closed('completed')
    const [duplicate] = await tx.select().from(holds).where(eq(holds.activeLabel, activeLabel))
    if (duplicate) throw new HoldError('Another order is using that name. Choose a different name.', 409)
    checkMenu(data, await readMenu(tx))
    const held: Held = { ...data, createdAt: clock().toISOString() }
    await tx.insert(holds).values({ operationId, fingerprint: key, state: 'active', activeLabel, held })
    return held
  })
}

// Completed and discarded IDs stay reserved. Release the name and remove the
// private label and unpaid basket from storage once the hold is closed.
async function closeHold(tx: Transaction, operationId: string, state: Terminal) {
  const prior = await find(tx, operationId)
  if (!prior) {
    if (state === 'discarded') throw new HoldError('No held order matches this ID.', 400)
    return
  }
  if (prior.state === 'discarded' && state === 'discarded') return
  if (prior.state !== 'active') throw closed(prior.state)
  await tx.update(holds).set({ state, activeLabel: null, held: null }).where(eq(holds.operationId, operationId))
}

export function completeHold(tx: Transaction, operationId: string) {
  return closeHold(tx, operationId, 'completed')
}

async function discard(db: PgliteDatabase, operationId: string) {
  if (!holdInputSchema.shape.operationId.safeParse(operationId).success) {
    throw new HoldError('Check the held order ID.', 400)
  }
  await db.transaction(tx => closeHold(tx, operationId, 'discarded'))
  return { operationId }
}

export function heldStore(db: PgliteDatabase, clock: Clock, sold: SaleExists) {
  return {
    list: () => list(db),
    hold: (input: HoldInput) => hold(db, input, clock, sold),
    discard: (operationId: string) => discard(db, operationId),
  }
}
