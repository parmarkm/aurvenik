import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  CartError, recoverCartSchema, releaseCartSchema, type RecoverCart, type RecoverableCart,
} from '../../shared/carts'
import { write } from './activity/context'
import { cartClaims } from './cartClaims'
import { checkClaim, cleared } from './paymentClaim'
import { staleCart } from './cartChecks'
import { holds } from './holdRows'
import { stockOrders } from './stockRows'

type Read = Pick<PgliteDatabase, 'select'>
type Write = Pick<PgliteDatabase, 'select' | 'insert' | 'update'>
type Order = typeof stockOrders.$inferSelect
type Actor = { username: string; admin: boolean }
type Clock = () => Date

const actions = pgTable('counter_cart_actions', {
  command: text().primaryKey(),
  orderId: text('order_id').notNull(),
  actor: text().notNull(),
  actedAt: text('acted_at').notNull(),
  previous: text().notNull(),
  reason: text(),
  result: jsonb().$type<RecoverableCart>().notNull(),
})

export const createCartActions = sql`
  CREATE TABLE IF NOT EXISTS counter_cart_actions (
    command text PRIMARY KEY, order_id text NOT NULL, actor text NOT NULL,
    acted_at text NOT NULL, previous text NOT NULL, reason text, result jsonb NOT NULL
  )
`

function snapshot({ orderId, change, allocation }: Order): RecoverableCart {
  const { command, owner, updatedAt, items, service = 'Dine in' } = change
  return { orderId, command, owner, updatedAt, service, items, allocation }
}

function openCarts(db: Read, { username, admin }: Actor, id?: string) {
  return db.select({ cart: stockOrders }).from(stockOrders).leftJoin(holds, eq(holds.operationId, stockOrders.orderId))
    .where(and(
      eq(stockOrders.state, 'open'), isNull(holds.operationId),
      sql`jsonb_array_length(${stockOrders.change}->'items') > 0`,
      admin ? undefined : sql`${stockOrders.change}->>'owner' = ${username}`,
      id ? eq(stockOrders.orderId, id) : undefined,
    )).orderBy(desc(sql`${stockOrders.change}->>'updatedAt'`), stockOrders.orderId)
}

async function act(tx: Write, input: RecoverCart, user: Actor, clock: Clock, reason: string | null) {
  const { orderId, previous, command } = input
  const actor = user.username
  const [prior] = await tx.select().from(actions).where(eq(actions.command, command))
  if (prior) {
    if (prior.orderId !== orderId || prior.actor !== actor || prior.previous !== previous || prior.reason !== reason) {
      throw new CartError('This cart command was used for another request.', 409)
    }
    return prior.result
  }
  const [row] = await openCarts(tx, user, orderId)
  if (!row || row.cart.change.command !== previous) throw staleCart()
  const now = clock()
  checkClaim(row.cart.change.payment ?? cleared, now)
  const actedAt = now.toISOString()
  const state = reason ? 'cancelled' : 'open'
  const result = { ...snapshot(row.cart), owner: actor, command, updatedAt: actedAt }
  const change = { ...row.cart.change, payment: undefined, service: result.service, owner: actor, command, previous, updatedAt: actedAt }
  await tx.insert(actions).values({ orderId, previous, command, actor, actedAt, reason, result })
  // Rotate only the edit token. Never rebuild the selected batches or their place in the queue.
  await tx.update(stockOrders).set({ state, change }).where(eq(stockOrders.orderId, orderId))
  return result
}

export function cartStore(db: PgliteDatabase, clock: Clock, day: (date: Date) => string) {
  return {
    ...cartClaims(db, clock, day),
    list: async (user: Actor) => (await openCarts(db, user)).map(({ cart }) => snapshot(cart)),
    recover: async (input: unknown, user: Actor) => {
      const parsed = recoverCartSchema.safeParse(input)
      if (!parsed.success) throw new CartError('Choose one open cart to recover.', 400)
      return write(db, tx => act(tx, parsed.data, user, clock, null))
    },
    release: async (input: unknown, user: Actor) => {
      if (!user.admin) throw new CartError('Sign in as an administrator to release an open cart.', 403)
      const parsed = releaseCartSchema.safeParse(input)
      if (!parsed.success) throw new CartError('Choose a cart and enter a reason of up to 240 characters.', 400)
      const { orderId, command } = await write(db, tx => act(tx, parsed.data, user, clock, parsed.data.reason))
      return { orderId, command }
    },
  }
}
