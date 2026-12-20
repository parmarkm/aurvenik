import { findMaterial, type MaterialItem } from './materialCatalog'
import { materialReceiptPrompt } from './materials'
import type { DocumentDraft } from './purchaseDocument'
import { linePrices } from './purchaseDocumentPrices'

export type PurchaseLine = NonNullable<ReturnType<typeof materialReceiptPrompt>> & {
  amount?: number
  tax?: number
}

// A rate always specifies its basis. A line tax is an amount, never an inferred tax slab.
function pricedLine(text: string): PurchaseLine | undefined {
  const parts = /^(.+?) (?:at|@) ₹?([\d,.]+)(?:\s*\/\s*| per )(kg|g|units?)(?: (?:plus|\+) ₹?([\d,.]+) (?:tax|gst))?$/i.exec(text)
  if (!parts) return
  const [, detail, rate, unit, tax] = parts
  const item = materialReceiptPrompt('Receive ' + detail)
  if (!item || (item.kind === 'packaging') !== /^unit/i.test(unit)) return
  const scale = /^kg$/i.test(unit) ? 1000 : 1
  const prices = linePrices('rate ' + rate + (tax ? ' tax ' + tax : ''), undefined, item.quantity, scale)
  if (!prices || (tax && prices.tax === undefined)) return
  return { ...item, amount: prices.amount, tax: prices.tax ?? 0 }
}

export function splitPurchaseLines(text: string) {
  return text.trim().split(/(?:\s*,\s*|\s+and\s+)(?=\d+(?:\.\d+)? (?:kg|g|units?) of )/i)
}

export function purchaseLines(text: string, mode: 'priced' | 'indent' = 'priced') {
  const parts = splitPurchaseLines(text)
  if (parts.length > 100) return
  const lines: PurchaseLine[] = []
  for (const part of parts) {
    const item = mode === 'indent' ? materialReceiptPrompt('Receive ' + part) : pricedLine(part)
    if (!item || /(?:;|,|\s(?:plus|at|and|@)\s)/i.test(item.name)) return
    lines.push(item)
  }
  return lines
}

export function resolvePurchaseLines(lines: PurchaseLine[], items: readonly MaterialItem[]) {
  if (!lines.length || lines.length > 100) return
  const resolved: DocumentDraft['lines'] = []
  const seen = new Set<string>()
  for (const { name, kind, quantity, amount, tax } of lines) {
    const item = findMaterial(items, kind, name)
    if (!item || seen.has(item.code)) return
    seen.add(item.code)
    const line = { code: item.code, quantity }
    resolved.push(amount === undefined ? line : { ...line, amount, tax })
  }
  return resolved
}
