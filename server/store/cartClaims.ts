import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CartError, cartClaimSchema } from '../../shared/carts'
import { claimSeconds } from '../../shared/holds'
import { MenuError } from '../../shared/products'
import { write } from './activity/context'
import { checkCartVersion, staleCart } from './cartChecks'
import { checkClaim } from './paymentClaim'
import { find } from './holdRows'
import { readMenu } from './products'
import { checkSaleMaterials } from './saleMaterials'
import { checkStock } from './stock'
import { stockOrders } from './stockRows'

function parse(input: unknown) {
  const result = cartClaimSchema.safeParse(input)
  if (!result.success) throw new CartError('Check the cart and payment details.', 400)
  return result.data
}

async function unclaim(db: PgliteDatabase, input: unknown, actor: string) {
  const order = parse(input)
  return write(db, async tx => {
    const where = eq(stockOrders.orderId, order.operationId)
    const [cart] = await tx.select().from(stockOrders).where(where)
    checkCartVersion(cart, order, actor)
    const current = cart.change.payment
    if (current && current.claimId !== order.claimId) throw staleCart()
    // Keep the cancelled claim ID so a delayed duplicate cannot reopen its cash window.
    if (current?.claimUntil) {
      const payment = { claimId: current.claimId, claimUntil: 0 }
      await tx.update(stockOrders).set({ change: { ...cart.change, payment } }).where(where)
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
      await checkSaleMaterials(tx, order.items, menu, now, cart.allocation)
      const current = cart.change.payment
      if (current && (current.claimUntil > now.getTime() || current.claimId === claimId)) {
        checkClaim(current, now, claimId)
        return { seconds: Math.floor((current.claimUntil - now.getTime()) / 1000) }
      }
      const payment = { claimId, claimUntil: now.getTime() + claimSeconds * 1000 }
      await tx.update(stockOrders).set({ change: { ...cart.change, payment } }).where(eq(stockOrders.orderId, operationId))
      return { seconds: claimSeconds }
    })
  }

  return { claim, unclaim: (input: unknown, actor: string) => unclaim(db, input, actor) }
}
