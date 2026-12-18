import { write } from './activity/context'
import { createHash } from 'node:crypto'
import { desc, eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { HoldError, holdInputSchema, holdKey, type Held, type HoldInput } from '../../shared/holds'
import type { MenuData } from '../../shared/products'
import { claims } from './holdClaims'
import { checkClaim, cleared } from './paymentClaim'
import { find, holds, type Terminal } from './holdRows'
import { kitchenTicket, ticketLines } from './holdTickets'
import { staleCart } from './cartChecks'
import { cancelStock, checkStock } from './stock'
import { readMenu } from './products'

type Transaction = Pick<PgliteDatabase, 'select' | 'update'>
type SaleExists = (tx: Transaction, operationId: string) => Promise<boolean>
type Clock = () => Date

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

function checkedLines(input: HoldInput, menu: MenuData) {
  if (input.menuRevision !== menu.revision) {
    throw new HoldError('The menu changed. Refresh the menu and review the order.', 409)
  }
  const lines = ticketLines(input, menu)
  if (!lines) throw new HoldError('Remove unavailable items before holding the order.', 409)
  return lines
}

async function checkAvailableForHold(
  tx: Parameters<typeof checkStock>[0], order: HoldInput, menu: MenuData,
  actor: string, day: (date: Date) => string, now: Date,
) {
  const cart = await checkStock(tx, order, day(now), menu, actor)
  checkClaim(cart?.change.payment ?? cleared, now)
}

async function hold(db: PgliteDatabase, input: HoldInput, actor: string, clock: Clock, sold: SaleExists, day?: (date: Date) => string) {
  const parsed = holdInputSchema.safeParse(input)
  if (!parsed.success) throw new HoldError('Check the order name, items and quantities.', 400)
  const data = parsed.data
  const { operationId } = data
  const key = fingerprint(data)
  const activeLabel = holdKey(data.label)
  // One serialized PGlite transaction checks both the sales and hold ledgers.
  return write(db, async tx => {
    const prior = await find(tx, operationId)
    if (prior && prior.held?.cartCommand !== data.cartCommand) throw staleCart()
    if (prior) return replay(prior, key)
    if (await sold(tx, operationId)) throw closed('completed')
    const [duplicate] = await tx.select().from(holds).where(eq(holds.activeLabel, activeLabel))
    if (duplicate) throw new HoldError('Another order is using that name. Choose a different name.', 409)
    const menu = await readMenu(tx)
    const lines = checkedLines(data, menu)
    if (day) await checkAvailableForHold(tx, data, menu, actor, day, clock())
    const held: Held = { ...data, createdAt: clock().toISOString() }
    await tx.insert(holds).values({
      operationId, fingerprint: key, state: 'active', activeLabel, held, ticketLines: lines,
    })
    return held
  })
}

// Completed and discarded IDs stay reserved. Release the name and remove the
// private label and unpaid basket from storage once the hold is closed.
async function closeHold(tx: Transaction, operationId: string, state: Terminal, now: Date, claimId?: string) {
  const prior = await find(tx, operationId)
  if (!prior) {
    if (claimId !== undefined) throw new HoldError('This payment has no matching held order.', 409)
    if (state === 'discarded') throw new HoldError('No held order matches this ID.', 400)
    return
  }
  if (prior.state === 'discarded' && state === 'discarded') return
  if (prior.state !== 'active') throw closed(prior.state)
  if (state === 'completed' && prior.held?.cartCommand && !claimId) throw staleCart()
  checkClaim(prior, now, claimId)
  await tx.update(holds).set({ state, activeLabel: null, held: null, ticketLines: null, ...cleared })
    .where(eq(holds.operationId, operationId))
  return !!claimId
}

export function completeHold(tx: Transaction, operationId: string, now: Date, claimId?: string) {
  return closeHold(tx, operationId, 'completed', now, claimId)
}

function checkId(operationId: string) {
  if (!holdInputSchema.shape.operationId.safeParse(operationId).success) {
    throw new HoldError('Check the held order ID.', 400)
  }
}

async function ticket(db: PgliteDatabase, operationId: string) {
  checkId(operationId)
  return kitchenTicket(await find(db, operationId))
}

async function discard(db: PgliteDatabase, operationId: string, clock: Clock, stock: boolean) {
  checkId(operationId)
  await write(db, async tx => {
    await closeHold(tx, operationId, 'discarded', clock())
    if (stock) await cancelStock(tx, operationId)
  })
  return { operationId }
}

export function heldStore(db: PgliteDatabase, clock: Clock, sold: SaleExists, day?: (date: Date) => string) {
  return {
    list: () => list(db),
    ticket: (operationId: string) => ticket(db, operationId),
    hold: (input: HoldInput, actor = 'local-demo') => hold(db, input, actor, clock, sold, day),
    discard: (operationId: string) => discard(db, operationId, clock, !!day),
    ...claims(db, clock, day),
  }
}
