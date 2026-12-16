import { menuProductSchema, type StockMode } from './products'

type Target = { barcode: string } | { name: string }
type Request = Target & { stockMode?: StockMode }
const modes = new Map<string, StockMode>([
  ['bakery batch', 'batch'], ['bought for resale', 'purchased'], ['made to order', 'made-to-order'],
])

export function stockPromptTarget(text: string): Target | undefined {
  const code = /^barcode (\d{6,18})$/.exec(text)
  if (code) return { barcode: code[1] }
  if (!text.startsWith('item ')) return
  const name = menuProductSchema.shape.name.safeParse(text.slice(5))
  if (name.success) return { name: name.data }
}

export function menuStockPrompt(text: string): Request | undefined {
  const phrase = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  if (phrase.startsWith('edit ')) return stockPromptTarget(phrase.slice(5))
  const change = /^set stock rule for (.+) to (bakery batch|bought for resale|made to order)$/.exec(phrase)
  if (!change) return
  const item = stockPromptTarget(change[1])
  if (item) return { ...item, stockMode: modes.get(change[2]) }
}
