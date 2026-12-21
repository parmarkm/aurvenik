import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ClosingPreview, ClosingRecord, ClosingSettings } from '../../shared/closing'
import type { SalesSummary } from '../../shared/contracts'
import { closingStock } from './closingStock'
import { dayWindow, type tradingWindow } from './tradingDay'

type Read = Pick<PgliteDatabase, 'select'>
type Window = ReturnType<typeof tradingWindow>
type CloseSales = SalesSummary & { creditIds?: string[] }
export type ReadSales = (tx: Read, window: Window) => Promise<CloseSales>

export async function previewClose(tx: Read, window: Window, settings: ClosingSettings, report: CloseSales) {
  const credits = report.creditIds ?? []
  const stock = await closingStock(tx, window, new Set([...credits, ...report.sales.map(sale => sale.operationId)]))
  const { day, cutoff, endCutoff } = window
  const data = {
    day, cutoff, ...(endCutoff && { endCutoff }), secondSigner: settings.secondSigner,
    stock, cash: report.total, orders: report.count, ...(credits.length && { creditOrders: credits.length }),
  }
  return { ...data, version: createHash('sha256').update(JSON.stringify(data)).digest('hex') }
}

// A close always covers its original IST interval, even after midnight or a settings edit.
function savedWindow({ day, cutoff, endCutoff }: ClosingPreview) {
  return dayWindow(day, cutoff, endCutoff)
}

export async function changedSales(tx: Read, preview: ClosingPreview, sales: ReadSales) {
  const window = savedWindow(preview)
  const report = await sales(tx, window)
  if (report.count !== preview.orders || report.total !== preview.cash) return { window, report }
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
