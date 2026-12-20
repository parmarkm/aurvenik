import { formatQuantity, type SupplyBook, type SupplyChange, type SupplyEntry } from '../../shared/supply'
import type { SupplyIntent } from '../../shared/supplyPrompt'

export const actions = {
  delivery: 'Receive delivery', invoice: 'Match invoice', issue: 'Issue for trial',
  reconcile: 'Reconcile trial', spec: 'Purchase defaults', pick: 'Estimate purchase',
  file: 'View evidence', stock: 'Site stock',
} satisfies Record<SupplyIntent['action'], string>

export function siteView(book: SupplyBook, siteId: string) {
  const entries = book.entries.filter(row => row.siteId === siteId)
  const lots = book.lots.filter(row => row.siteId === siteId)
  const items = new Map(book.items.map(row => [row.code, row]))
  const records = new Map(entries.map(row => [row.operationId, row]))
  const site = book.sites.find(row => row.id === siteId)
  function delivery(receiptId: string) {
    const row = records.get(receiptId)?.change
    return row?.action === 'delivery' ? row : undefined
  }
  function quantity(code: string, value: number) {
    const kind = items.get(code)?.kind
    return kind ? formatQuantity(value, kind) : 'Unknown unit'
  }
  return { book, siteId, site, entries, lots, records, items, delivery, quantity }
}

export type View = ReturnType<typeof siteView>

function codes(view: View, change: SupplyChange): (string | undefined)[] {
  if ('code' in change) return [change.code]
  if (change.action === 'invoice') return change.lines.map(line => view.delivery(line.receiptId)?.code)
  if (change.action === 'issue') return [view.delivery(change.receiptId)?.code]
  const issue = view.records.get(change.issueId)?.change
  return issue?.action === 'issue' ? [view.delivery(issue.receiptId)?.code] : []
}

export function matches(view: View, row: SupplyEntry, intent: SupplyIntent) {
  if (row.siteId !== view.siteId) return false
  const { action, code, invoiceNumber, reference } = intent
  if (action === 'file' && !row.evidence) return false
  if (code && !codes(view, row.change).includes(code)) return false
  const change = row.change
  if (invoiceNumber) return change.action === 'invoice' && change.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase()
  if (reference) return change.action === 'delivery' && change.reference.toLowerCase() === reference.toLowerCase()
  return true
}
