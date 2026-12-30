import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CartError, cartClaimSchema } from '../../shared/carts'
import { claimSeconds } from '../../shared/holds'
import { MenuError } from '../../shared/products'
import { write } from './activity/context'
import { checkCartVersion, staleCart } from './cartChecks'
import { checkClaim } from './paymentClaim'
import { find } from './holdRows'
import { readMenu } from './products'
import { requireReadiness } from './readiness'
import { checkStock } from './stock'
import { editCart, findStockOrder } from './stockRows'

function parse(input: unknown) {
  const result = cartClaimSchema.safeParse(input)
  if (!result.success) throw new CartError('Check the cart and payment details.', 400)
  return result.data
}

async function unclaim(db: PgliteDatabase, input: unknown, actor: string) {
  const order = parse(input)
  return write(db, async tx => {
    const cart = await findStockOrder(tx, order.operationId)
    checkCartVersion(cart, order, actor)
    const current = cart.change.payment
    if (current && current.claimId !== order.claimId) throw staleCart()
    // Keep the cancelled claim ID so a delayed duplicate cannot reopen its cash window.
    if (current?.claimUntil) {
      const payment = { claimId: current.claimId, claimUntil: 0 }
      await editCart(tx, order.operationId, { ...cart.change, payment })
    }
    return { released: true } as const
  })
}

export function cartClaims(db: PgliteDatabase, clock: () => Date, day: (date: Date) => string) {
  async function claim(input: unknown, actor: string) {
    const order = parse(input)
    const { operationId, claimId } = order
    return write(db, async tx => {
      const now = clock()
      if (await find(tx, operationId)) throw staleCart()
      const menu = await readMenu(tx)
      if (menu.revision !== order.menuRevision) throw new MenuError('Review the new prices before charging.', 412)
      const cart = await checkStock(tx, order, day(now), menu, actor)
      if (!cart) throw staleCart()
      const current = cart.change.payment
      if (current && (current.claimUntil > now.getTime() || current.claimId === claimId)) checkClaim(current, now, claimId)
      await requireReadiness(tx, order, actor, now)
      if (current && (current.claimUntil > now.getTime() || current.claimId === claimId)) {
        return { seconds: Math.floor((current.claimUntil - now.getTime()) / 1000) }
      }
      const payment = { claimId, claimUntil: now.getTime() + claimSeconds * 1000 }
      await editCart(tx, operationId, { ...cart.change, payment })
      return { seconds: claimSeconds }
    })
  }

  return { claim, unclaim: (input: unknown, actor: string) => unclaim(db, input, actor) }
}

// A verified sandbox payment may finish after its original reservation expires.
// Recheck the exact saved cart and reject any newer active payment claim.
export async function renewVerifiedCart(
  tx: Parameters<typeof editCart>[0] & Parameters<typeof findStockOrder>[0], input: unknown, actor: string, now: Date,
) {
  const order = parse(input)
  const cart = await findStockOrder(tx, order.operationId)
  checkCartVersion(cart, order, actor)
  if (!cart) throw staleCart()
  const active = cart.change.payment
  if (active && active.claimUntil > now.getTime()) {
    checkClaim(active, now, order.claimId)
    return
  }
  await editCart(tx, order.operationId, {
    ...cart.change, payment: { claimId: order.claimId, claimUntil: now.getTime() + claimSeconds * 1000 },
  })
}
