import { asc, ne } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { batchLocations } from '../../shared/batches'
import type { ClosingStock } from '../../shared/closing'
import { approvedWaste } from '../../shared/waste'
import { plans } from './batches'
import { stockOrders } from './stockRows'
import type { tradingWindow } from './tradingDay'

export function stockRow({ number, snapshot }: typeof plans.$inferSelect, sold: number, reserved: number): ClosingStock {
  const { bakery, transit, received } = batchLocations(snapshot)
  const bakeryWaste = approvedWaste(snapshot, 'bakery')
  const outletWaste = approvedWaste(snapshot, 'outlet')
  const pendingWaste = snapshot.waste?.reduce((sum, entry) => sum + (entry.status === 'pending' ? entry.quantity : 0), 0) ?? 0
  return {
    batch: number, name: snapshot.name, produced: snapshot.output?.quantity ?? 0, sold, reserved, transit,
    bakery: bakery - bakeryWaste, outlet: received - sold - outletWaste, waste: bakeryWaste + outletWaste, pendingWaste,
  }
}

export function hadActivity(snapshot: typeof plans.$inferSelect['snapshot'], window: ReturnType<typeof tradingWindow>) {
  const within = (timestamp?: string) => Boolean(timestamp && timestamp >= window.start && timestamp < window.end)
  return snapshot.output?.manufactured === window.day || snapshot.dispatches?.some(row => within(row.dispatchedAt)) ||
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
  return batches.filter(row => row.snapshot.output)
    .filter(row => {
      const { snapshot } = row
      const locations = batchLocations(snapshot)
      return locations.bakery > approvedWaste(snapshot, 'bakery') || locations.transit > 0 ||
        locations.received > (sold.get(row.number) ?? 0) + approvedWaste(snapshot, 'outlet') ||
        hadActivity(snapshot, window) || soldToday.has(row.number)
    })
    .map(row => stockRow(row, sold.get(row.number) ?? 0, reserved.get(row.number) ?? 0))
}
