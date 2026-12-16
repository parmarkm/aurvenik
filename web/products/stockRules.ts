import { hasBarcode, requiresStock, type MenuData, type MenuProduct, type StockMode } from '../../shared/products'
import type { ProductStock } from '../../shared/stock'

export const ruleNames: Record<StockMode, string> = {
  batch: 'Bakery batch',
  purchased: 'Bought for resale',
  'made-to-order': 'Made to order',
}

export const ruleHelp: Record<StockMode, string> = {
  batch: 'Send from the bakery and receive at the outlet before selling.',
  purchased: 'Use Receive purchase in Batches to add outlet stock before selling.',
  'made-to-order': 'Prepare on request. Sales do not deduct finished stock.',
}

export function ruleLocked(menu: MenuData, id?: string) {
  const stock = id ? menu.stock?.[id] : undefined
  return !!stock?.ruleLocked || !!stock?.batches.length
}

export function itemStatus(item: MenuProduct, stock?: ProductStock) {
  if (!item.active) return { label: 'Archived' }
  if (!hasBarcode(item)) return { label: 'Needs barcode', warning: true }
  if (!requiresStock(item) && !stock?.batches.length) return { label: 'Active', ready: true }
  if (!stock?.outlet) return { label: 'No outlet stock', warning: true }
  return { label: stock.outlet + ' at outlet', ready: true }
}
