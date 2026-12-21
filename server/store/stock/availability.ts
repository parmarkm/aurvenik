import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { availableBakery, availableOutlet } from '../../../shared/batches'
import { readBatches, type BatchRow } from '../batchRows'
import { batchBalances } from '../shortageRows'
import { stockPriority } from '../stockPriority'
import { readStockOrders } from '../stockRows'

export function availableBatch({ number, snapshot }: BatchRow, day: string, spent: number) {
  const expiry = snapshot.output?.expiry ?? snapshot.expiry
  const sellable = expiry >= day
  return {
    number, productId: snapshot.productId, expiry,
    bakery: sellable ? availableBakery(snapshot) : 0,
    outlet: sellable ? availableOutlet(snapshot, spent) : 0,
    held: sellable && !!snapshot.shortages?.outlet.pending,
  }
}

export async function availability(tx: Pick<PgliteDatabase, 'select'>, day: string, own?: string) {
  const rows = await readBatches(tx)
  const priority = stockPriority(await readStockOrders(tx))
  const balances = await batchBalances(tx, rows)
  const batches = balances.map(row => {
    const batch = availableBatch(row, day, priority.sold.get(row.number) ?? 0)
    return { ...batch, outlet: priority.outlet(row.number, batch.outlet, own) }
  }).sort((a, b) => a.expiry.localeCompare(b.expiry) || a.number - b.number)
  return { batches, next: priority.next }
}
