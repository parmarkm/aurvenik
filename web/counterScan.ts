import { BasketError, setQuantity } from '../shared/basket'
import { planCode, planNumber } from '../shared/planCode'
import { findScanned } from '../shared/scan'
import type { Order } from './order'

function scannedProduct(order: Order, barcode: string, batch?: number) {
  const { products, stock } = order.menu.data
  if (!batch) return findScanned(products, barcode)
  const match = Object.entries(stock ?? {}).find(([, item]) => item.batches.some(row => row.number === batch))
  const product = products.find(item => item.active && item.id === match?.[0])
  if (!product) throw new BasketError('No produced batch matches this barcode.')
  return product
}

export function resolveScan(order: Order, barcode: string) {
  const batch = planNumber(barcode.trim())
  const item = scannedProduct(order, barcode, batch)
  const count = order.items.find(line => line.productId === item.id)?.quantity ?? 0
  if (count >= 99) throw new BasketError('This item is already at the limit of 99.')
  if (!count && order.items.length >= 100) throw new BasketError('Limit of 100 items reached.')
  return { item, count, batch }
}

export function batchPreview(order: Order, batch: number) {
  const { item, count } = resolveScan(order, planCode(batch))
  const target = setQuantity(order.draft, item.id, count + 1)
  return { target, batch }
}
