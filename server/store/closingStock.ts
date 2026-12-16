import { asc, ne } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { batchLocations } from '../../shared/batches'
import type { ClosingStock } from '../../shared/closing'
import { approvedWaste } from '../../shared/waste'
import { batchBalances } from './shortageRows'
import { plans } from './batches'
import { stockOrders } from './stockRows'
import type { tradingWindow } from './tradingDay'

export function stockRow({ number, snapshot }: typeof plans.$inferSelect, sold: number, reserved: number): ClosingStock {
  const { bakery, transit, received } = batchLocations(snapshot)
  const bakeryWaste = approvedWaste(snapshot, 'bakery')
  const outletWaste = approvedWaste(snapshot, 'outlet')
  const pendingWaste = snapshot.waste?.reduce((sum, entry) => sum + (entry.status === 'pending' ? entry.quantity : 0), 0) ?? 0
  return {
    batch: number, name: snapshot.name, produced: snapshot.purchase ? 0 : snapshot.output?.quantity ?? 0, sold, reserved, transit,
    ...(snapshot.purchase && { purchase: { lot: snapshot.purchase.lot, received } }),
    bakery: bakery - bakeryWaste - (snapshot.shortages?.bakery.missing ?? 0),
    outlet: received - sold - outletWaste - (snapshot.shortages?.outlet.missing ?? 0),
    waste: bakeryWaste + outletWaste, pendingWaste,
    ...(snapshot.shortages && { shortages: snapshot.shortages }),
  }
}

export function hadActivity(snapshot: typeof plans.$inferSelect['snapshot'], window: ReturnType<typeof tradingWindow>) {
  const within = (timestamp?: string) => Boolean(timestamp && timestamp >= window.start && timestamp < window.end)
  const produced = !snapshot.purchase && snapshot.output?.manufactured === window.day
  return produced || snapshot.dispatches?.some(row => within(row.dispatchedAt)) ||
    snapshot.receipts?.some(row => within(row.receivedAt)) ||
    snapshot.waste?.some(row => within(row.reportedAt) || within(row.decidedAt))
}

export async function batchUsage(db: Pick<PgliteDatabase, 'select'>, saleIds: Set<string>) {
  const orders = await db.select({ orderId: stockOrders.orderId, state: stockOrders.state, allocation: stockOrders.allocation })
    .from(stockOrders).where(ne(stockOrders.state, 'cancelled'))
  const sold = new Map<number, number>()
  const reserved = new Map<number, number>()
  const soldToday = new Set<number>()
  for (const order of orders) {
    const totals = order.state === 'sold' ? sold : reserved
    for (const { batch, quantity } of order.allocation) {
      totals.set(batch, (totals.get(batch) ?? 0) + quantity)
      if (order.state === 'sold' && saleIds.has(order.orderId)) soldToday.add(batch)
    }
  }
  return { sold, reserved, soldToday }
}

export async function closingStock(db: Pick<PgliteDatabase, 'select'>, window: ReturnType<typeof tradingWindow>, saleIds: Set<string>) {
  const batches = await db.select().from(plans).orderBy(asc(plans.number))
  const { sold, reserved, soldToday } = await batchUsage(db, saleIds)
  const completed = batches.filter(row => row.snapshot.output)
  const balances = await batchBalances(db, completed)
  return balances.flatMap(row => {
    const stock = stockRow(row, sold.get(row.number) ?? 0, reserved.get(row.number) ?? 0)
    const active = stock.bakery > 0 || stock.transit > 0 || stock.outlet > 0
    return active || hadActivity(row.snapshot, window) || soldToday.has(row.number) ? [stock] : []
  })
}
