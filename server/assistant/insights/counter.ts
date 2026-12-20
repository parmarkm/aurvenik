import type { ClosingView } from '../../../shared/closing'
import type { SalesSummary } from '../../../shared/contracts'
import type { ShortageReport } from '../../../shared/shortages'
import type { Held } from '../../../shared/holds'
import { productSales } from '../../../shared/productSales'
import { requiresStock, type MenuData } from '../../../shared/products'
import type { Recipe } from '../../../shared/recipes'
import { evidence, inr } from './evidence'

export function sales(data: SalesSummary) {
  const { products } = productSales(data)
  return evidence('Paid receipts · trading day ' + data.day,
    inr(data.total) + ' across ' + data.count + ' paid orders · ' + products.length + ' products',
    products.map(row => row.name + ' · ' + row.quantity + ' sold · ' + inr(row.total)))
}

export function orders(data: SalesSummary) {
  return evidence('Paid receipts · trading day ' + data.day, data.count + ' paid orders · ' + inr(data.total),
    data.sales.map(row => '#' + row.number + ' · ' + row.service + ' · ' + inr(row.total)))
}

export function holds(records: Held[]) {
  return evidence('Held orders', records.length + ' orders on hold', records.map(row => {
    const items = row.items.reduce((sum, line) => sum + line.quantity, 0)
    return row.label + ' · ' + row.service + ' · ' + items + ' units'
  }))
}

export function closing({ preview, record, lateSales }: Omit<ClosingView, 'accounts'>) {
  const status = record?.signature ? 'Signed' : record ? 'Awaiting second signature' : 'Awaiting submission'
  const sales = lateSales?.length ? ' · ' + lateSales.length + ' later sales to review' : ''
  return evidence('Night close · trading day ' + preview.day, status + ' · expected cash ' + inr(preview.cash) + sales,
    preview.stock.map(row => '#' + row.batch + ' ' + row.name + ' · ' + row.bakery + ' in bakery · ' + row.outlet + ' at outlet'))
}

export function menu({ products, revision }: MenuData) {
  const active = products.filter(item => item.active)
  return evidence('Menu · revision ' + revision, active.length + ' active products · ' + (products.length - active.length) + ' archived',
    products.map(row => row.name + ' · ' + inr(row.price) + (row.active ? '' : ' · archived')))
}

export function recipes({ products }: MenuData, records: Recipe[]) {
  const lookup = new Map(records.map(item => [item.productId, item]))
  const active = products.filter(item => item.active)
  const covered = active.filter(item => lookup.has(item.id)).length
  return evidence('Active menu and saved recipes', covered + ' of ' + active.length + ' active products have a recipe', active.map(item => {
    const row = lookup.get(item.id)
    const details = row ? row.ingredients.length + ' ingredients · yield ' + (row.yieldUnits ?? 'unset') : 'no saved recipe'
    return item.name + (requiresStock(item) ? ' · stocked · ' : ' · made to order · ') + details
  }))
}

export function shortages(rows: ShortageReport[]) {
  const pending = rows.filter(row => row.status === 'pending').length
  return evidence('Night close · shortage reports', rows.length + ' reports · ' + pending + ' pending review',
    rows.map(row => row.day + ' · ' + row.location + ' · ' + row.name + ' · ' + row.quantity + ' reported · ' + row.status))
}
