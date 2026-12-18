import { desc } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { SalesSummary } from '../../shared/contracts'
import type { DashboardBatch, DashboardData } from '../../shared/dashboard'
import { outstanding } from '../../shared/replenishment'
import { readMaterialBook } from './materialBook'
import { batchBalances } from './shortageRows'
import { plans } from './batches'
import { tradingSchedule } from './closingSettings'
import { batchUsage, hadActivity, stockRow } from './closingStock'
import { availableBatch } from './stock'
import { tradingWindow } from './tradingDay'

type Read = Pick<PgliteDatabase, 'select'>
type Window = ReturnType<typeof tradingWindow>
type ReadSales = (tx: Read, window: Window) => Promise<SalesSummary>
type Usage = Awaited<ReturnType<typeof batchUsage>>

function batchDetails(row: typeof plans.$inferSelect, usage: Usage, today: string): DashboardBatch {
  const { snapshot, number } = row
  const sold = usage.sold.get(number) ?? 0
  const reserved = usage.reserved.get(number) ?? 0
  const { batch, ...physical } = stockRow(row, sold, reserved)
  const available = availableBatch(row, today, sold + reserved)
  const requested = snapshot.replenishments?.reduce((sum, request) => sum + outstanding(request), 0) ?? 0
  return {
    ...physical, number: batch, productId: snapshot.productId, planned: snapshot.purchase ? 0 : snapshot.quantity, requested,
    ...(!snapshot.output && snapshot.production ? { readyAt: snapshot.production.expectedReadyAt } : {}),
    ...(!snapshot.output && snapshot.production?.stage && { stage: snapshot.production.stage }),
    expiry: available.expiry, expired: Boolean(snapshot.output && available.expiry < today),
    availableBakery: available.bakery, availableOutlet: available.outlet,
  }
}

async function liveBatches(tx: Read, window: Window, today: string, report: SalesSummary) {
  const usage = await batchUsage(tx, new Set(report.sales.map(sale => sale.operationId)))
  const rows = await tx.select().from(plans).orderBy(desc(plans.number))
  const balances = await batchBalances(tx, rows)
  return balances.flatMap(row => {
    const batch = batchDetails(row, usage, today)
    const active = !row.snapshot.output || batch.bakery || batch.outlet || batch.transit || batch.requested
    const held = batch.shortages?.bakery.pending || batch.shortages?.outlet.pending
    if (active || held || usage.soldToday.has(row.number) || hadActivity(row.snapshot, window)) return [batch]
    return []
  })
}

function salesTotals({ total, count, sales }: SalesSummary) {
  const units = sales.flatMap(sale => sale.lines).reduce((sum, line) => sum + line.quantity, 0)
  return { total, count, units }
}

async function materialAlerts(tx: PgliteDatabase, now: Date) {
  const { view: { balances, reviews }, forecast } = await readMaterialBook(tx, now)
  return {
    ...(forecast.alerts ? { alerts: forecast.alerts } : {}),
    shortages: balances.filter(row => row.available < 0).length,
    pending: reviews.filter(row => row.status === 'pending').length,
  }
}

export function dashboardStore(db: PgliteDatabase, clock: () => Date, readSales: ReadSales) {
  return {
    read: (includeSales: boolean, includeMaterials = false): Promise<DashboardData> => db.transaction(async tx => {
      const now = clock()
      const { current: window } = await tradingSchedule(tx, now)
      const cutoff = window.endCutoff ?? window.cutoff
      // Expiry follows the outlet calendar even before the trading day rolls over.
      const today = tradingWindow(now, '00:00').day
      const report = await readSales(tx, window)
      return {
        asOf: now.toISOString(), today, day: window.day, cutoff,
        ...(includeMaterials ? { materials: await materialAlerts(tx, now) } : {}),
        ...(includeSales ? { sales: salesTotals(report) } : {}),
        batches: await liveBatches(tx, window, today, report),
      }
    }),
  }
}
