import { isDeepStrictEqual } from 'node:util'
import { CartError } from '../../shared/carts'
import type { Checkout, OrderItem } from '../../shared/contracts'
import type { StockChange } from '../../shared/stock'
import type { stockOrders } from './stockRows'

type Order = typeof stockOrders.$inferSelect

export function staleCart() {
  return new CartError('This cart was changed, moved or closed. Check open carts and Sales before starting another.', 409)
}

export function byProduct(items: OrderItem[]) {
  return Object.fromEntries(items.map(({ productId, quantity }) => [productId, quantity]))
}

export function checkCartEdit(prior: Order | undefined, input: StockChange, actor: string) {
  const change = prior?.change
  if (!change?.service) return
  if (prior?.state !== 'open' || change.owner !== actor || !input.service) throw staleCart()
  if (input.command !== change.command && input.previous !== change.command) throw staleCart()
}

// A named hold has its own claim. The caller has already validated that claim in this transaction.
export function checkCartVersion(prior: Order | undefined, order: Checkout, actor: string) {
  if (order.claimId) return
  const change = prior?.change
  if (!change?.service && !order.cartCommand) return
  if (!change || prior?.state !== 'open' || change.owner !== actor || change.command !== order.cartCommand) throw staleCart()
  if (change.service !== order.service || !isDeepStrictEqual(byProduct(change.items), byProduct(order.items))) throw staleCart()
}
