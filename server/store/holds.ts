import { write } from './activity/context'
import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { HoldError, holdInputSchema, holdKey, type Held, type HoldInput } from '../../shared/holds'
import type { MenuData } from '../../shared/products'
import { paidInstructions } from './holdRows/instructions'
import { kitchenService } from './holds/kitchen'
import type { CorrectedOrders } from './holds/kitchenReview'
import { cancellations } from './holds/cancel'
import { claims } from './holdClaims'
import { checkClaim, cleared } from './paymentClaim'
import { find, finishHold, hasActiveLabel, list, saveHold, type HoldRecord } from './holdRows'
import { amendOrder } from './holds/amend'
import { holdOutlet } from './holds/access'
import { readTicket, ticketLines } from './holdTickets'
import { staleCart } from './cartChecks'
import { checkStock } from './stock'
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

function replay(row: HoldRecord, key: string) {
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
    const duplicate = await hasActiveLabel(tx, activeLabel)
    if (duplicate) throw new HoldError('Another order is using that name. Choose a different name.', 409)
    const menu = await readMenu(tx)
    const lines = checkedLines(data, menu)
    if (day) await checkAvailableForHold(tx, data, menu, actor, day, clock())
    const held: Held = { ...data, createdAt: clock().toISOString() }
    await saveHold(tx, {
      operationId, fingerprint: key, state: 'active', activeLabel, held, ticketLines: lines,
      outlet: day ? await holdOutlet(tx) : null,
    })
    return held
  })
}

// Completed and discarded IDs stay reserved. Release the name and remove the
// private label and unpaid basket from storage once the hold is closed.
export async function completeHold(
  tx: Transaction, operationId: string, now: Date, claimId?: string, items?: Held['items'],
  paid?: Parameters<typeof paidInstructions>[1],
) {
  const prior = await find(tx, operationId)
  if (!prior) {
    if (claimId !== undefined) throw new HoldError('This payment has no matching held order.', 409)
    return
  }
  if (prior.state !== 'active') throw closed(prior.state)
  if (prior.held?.cartCommand && !claimId) throw staleCart()
  if (prior.held?.revision) {
    const expected = new Map(prior.held.items.map(line => [line.productId, line.quantity]))
    if (items?.length !== expected.size || items.some(item => expected.get(item.productId) !== item.quantity)) {
      throw new HoldError('The kitchen ticket changed. Resume the current order before taking payment.', 409)
    }
  }
  checkClaim(prior, now, claimId)
  const instructions = paid && prior.outlet ? paidInstructions(prior, paid) : undefined
  await finishHold(tx, operationId, 'completed', undefined, instructions)
  return !!claimId
}

function checkId(operationId: string) {
  if (!holdInputSchema.shape.operationId.safeParse(operationId).success) {
    throw new HoldError('Check the held order ID.', 400)
  }
}

async function ticket(db: PgliteDatabase, operationId: string) {
  checkId(operationId)
  return db.transaction(async tx => readTicket(tx, operationId, await find(tx, operationId)))
}

export function heldStore(
  db: PgliteDatabase, clock: Clock, sold: SaleExists, day?: (date: Date) => string, corrected?: CorrectedOrders,
) {
  return {
    list: () => list(db),
    kitchen: kitchenService(db, clock, !!day, corrected),
    amend: amendOrder(db, clock, day),
    ticket: (operationId: string) => ticket(db, operationId),
    hold: (input: HoldInput, actor = 'local-demo') => hold(db, input, actor, clock, sold, day),
    ...cancellations(db, clock, !!day),
    ...claims(db, clock, day),
  }
}
