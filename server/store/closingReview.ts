import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { ClosingError, type ClosingPreview, type ClosingRecord, type ClosingSettings } from '../../shared/closing'
import type { SalesSummary } from '../../shared/contracts'
import { closingStock } from './closingStock'
import { dayWindow, type tradingWindow } from './tradingDay'

type Read = Pick<PgliteDatabase, 'select'>
type Window = ReturnType<typeof tradingWindow>
type CloseSales = SalesSummary & Pick<ClosingPreview, 'advanceCollected' | 'advanceCount'> & { creditIds?: string[]; tenders?: ClosingPreview['tenders'] | null }
export type ReadSales = (tx: Read, window: Window) => Promise<CloseSales>

function amounts(report: CloseSales) {
  const { tenders } = report
  if (tenders === null) throw new ClosingError('Recorded payment methods do not match paid sales. Review the receipts before closing.', 409)
  return { cash: tenders?.cash ?? report.total, ...(tenders && { tenders }) }
}

export async function previewClose(tx: Read, window: Window, settings: ClosingSettings, report: CloseSales) {
  const collection = amounts(report)
  const credits = report.creditIds ?? []
  const stock = await closingStock(tx, window, new Set([...credits, ...report.sales.map(sale => sale.operationId)]))
  const { day, cutoff, endCutoff } = window
  const data = {
    day, cutoff, ...(endCutoff && { endCutoff }), secondSigner: settings.secondSigner,
    stock, ...collection, orders: report.count,
    ...(report.advanceCount && { advanceCollected: report.advanceCollected, advanceCount: report.advanceCount }), ...(credits.length && { creditOrders: credits.length }),
  }
  return { ...data, version: createHash('sha256').update(JSON.stringify(data)).digest('hex') }
}

// A close always covers its original IST interval, even after midnight or a settings edit.
function savedWindow({ day, cutoff, endCutoff }: ClosingPreview) {
  return dayWindow(day, cutoff, endCutoff)
}

function tenderChanged(preview: ClosingPreview, current: ReturnType<typeof amounts>) {
  return current.cash !== preview.cash ||
    (current.tenders?.upi ?? 0) !== (preview.tenders?.upi ?? 0) ||
    (current.tenders?.card ?? 0) !== (preview.tenders?.card ?? 0)
}

export async function changedSales(tx: Read, preview: ClosingPreview, sales: ReadSales) {
  const window = savedWindow(preview)
  const report = await sales(tx, window)
  if (report.count !== preview.orders || (report.advanceCount ?? 0) !== (preview.advanceCount ?? 0) ||
      tenderChanged(preview, amounts(report))) return { window, report }
  // An on-account sale changes physical stock even when the drawer is unchanged.
  if ((report.creditIds?.length ?? 0) !== (preview.creditOrders ?? 0)) return { window, report }
}

// Paid receipts are append-only, numbered in commit order and read newest first.
// A clock timestamp alone cannot separate two sales made at the same instant.
function additions(report: SalesSummary, priorCount: number) {
  return report.sales.slice(0, Math.max(0, report.count - priorCount)).reverse()
    .map(({ number, createdAt, total }) => ({ number, createdAt, total }))
}

export async function reviewClose(tx: Read, record: ClosingRecord, settings: ClosingSettings, sales: ReadSales) {
  const change = await changedSales(tx, record.preview, sales)
  if (!change) return {}
  const { report, window } = change
  const recount = await previewClose(tx, window, settings, report)
  return { recount, lateSales: additions(report, record.preview.orders) }
}
