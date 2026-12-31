import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { TotalQuery } from '../../shared/counterTotal'
import { authorize, holdOutlet } from './counterAccess'
import { byProduct, checkCartVersion, staleCart } from './cartChecks'
import { find } from './holdRows'
import { checkClaim, cleared } from './paymentClaim'
import { saleExists } from './saleRows'
import { findStockOrder } from './stockRows'

type Reader = Pick<PgliteDatabase, 'select'>

async function savedCart(tx: Reader, query: TotalQuery, actor: string, now: Date) {
  const cart = await findStockOrder(tx, query.operationId)
  checkCartVersion(cart, query, actor)
  if (!cart) return
  const { change, state } = cart
  if (state !== 'open' || (change.owner && change.owner !== actor) ||
      !isDeepStrictEqual(byProduct(query.items), byProduct(change.items))) throw staleCart()
  checkClaim(change.payment ?? cleared, now)
}

export async function reviewBasket(tx: Reader, query: TotalQuery, actor: string, now: Date) {
  const row = await find(tx, query.operationId)
  const outlet = row ? row.outlet : await holdOutlet(tx)
  await authorize(tx, actor, outlet)
  if (await saleExists(tx, query.operationId)) throw staleCart()
  if (row) {
    const held = row.held
    if (!held || row.state !== 'active' || query.holdRevision !== (held.revision ?? 0) ||
        query.service !== held.service || !isDeepStrictEqual(byProduct(query.items), byProduct(held.items))) {
      throw staleCart()
    }
    checkClaim(row, now)
  } else {
    if (query.holdRevision !== undefined) throw staleCart()
    await savedCart(tx, query, actor, now)
  }
  return outlet
}
