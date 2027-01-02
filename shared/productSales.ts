import type { DailyTotal, Sale, SaleLine, SalesSummary } from './contracts'

export type ProductRow = {
  productId: string
  name: string
  quantity: number
  orders: number
  total: number
}

export type SalesAnswer = DailyTotal & { products?: ProductRow[]; ranking?: Metric; receipt?: Sale; invoice?: true }
export type Metric = 'quantity' | 'orders' | 'total'

type Entry = { latest: number; row: ProductRow }

function addLine(entry: Entry, line: SaleLine, number: number, firstInOrder: boolean) {
  const { row } = entry
  if (number > entry.latest) {
    entry.latest = number
    row.name = line.name
  }
  row.quantity += line.quantity
  row.total += line.quantity * line.price - (line.discount ?? 0)
  if (firstInOrder) row.orders++
}

function addReceipt(entries: Map<string, Entry>, sale: Sale) {
  const seen = new Set<string>()
  for (const line of sale.lines) {
    const { productId, name } = line
    const entry = entries.get(productId) ?? {
      latest: sale.number,
      row: { productId, name, quantity: 0, orders: 0, total: 0 },
    }
    addLine(entry, line, sale.number, !seen.has(productId))
    seen.add(productId)
    entries.set(productId, entry)
  }
}

export function rankProducts(rows: ProductRow[], by: Metric) {
  return [...rows].sort((a, b) =>
    b[by] - a[by] || b.total - a.total ||
    a.name.localeCompare(b.name, 'en-IN') || a.productId.localeCompare(b.productId, 'en-IN'))
}

// The discount is for the whole line, including any indivisible paise.
// The latest receipt supplies the display name even after a rename.
export function productSales({ day, total, count, sales }: SalesSummary) {
  const entries = new Map<string, Entry>()
  for (const sale of sales) addReceipt(entries, sale)
  const rows = Array.from(entries.values(), ({ row }) => row)
  return { day, total, count, products: rankProducts(rows, 'total') }
}

// The prompt changes the initial sort only. The report still includes all products.
export function requestedRanking(text: string): Metric {
  if (/\b(?:qty|quantit(?:y|ies)|units?|pieces?)\b/i.test(text)) return 'quantity'
  if (/\b(?:by|most) (?:order|orders|receipt|receipts)\b/i.test(text)) return 'orders'
  return 'total'
}
