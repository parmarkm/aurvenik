import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { StockError } from '../../../shared/stock'
import { checkClaim, cleared } from '../paymentClaim'
import { findStockOrder } from '../stockRows'

// Only open picks are released. Do not reallocate against today's menu or expiry.
export async function heldReservation(tx: Pick<PgliteDatabase, 'select'>, orderId: string, now: Date) {
  const prior = await findStockOrder(tx, orderId)
  if (prior && prior.state !== 'open') throw new StockError('This reservation is already closed.')
  checkClaim(prior?.change.payment ?? cleared, now)
  return prior?.allocation.reduce((units, line) => units + line.quantity, 0) ?? 0
}
