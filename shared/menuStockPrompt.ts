import type { StockMode } from './products'

type Request = { barcode: string; stockMode?: StockMode }
const modes = new Map<string, StockMode>([
  ['bakery batch', 'batch'], ['bought for resale', 'purchased'], ['made to order', 'made-to-order'],
])

export function menuStockPrompt(text: string): Request | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  const edit = /^edit barcode (\d{6,18})$/.exec(phrase)
  if (edit) return { barcode: edit[1] }
  const change = /^set stock rule for barcode (\d{6,18}) to (.+)$/.exec(phrase)
  if (!change) return
  const stockMode = modes.get(change[2])
  if (stockMode) return { barcode: change[1], stockMode }
}
