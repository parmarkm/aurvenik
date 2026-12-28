import type { Policy } from './schema'
import type { BillEntry, BillRow } from './types'

export function billingPolicy(entries: BillEntry[]): Policy | undefined {
  const change = entries.findLast(row => row.change.kind === 'setup')?.change
  return change?.kind === 'setup' ? change.policy : undefined
}

// The index holds no buyer, address, GSTIN or free-text reason. Full documents
// are a separate deliberate read with its own permission and audit.
function summary(entry: BillEntry): BillRow {
  const { id, revision, change, at, actor, document, receipt, journal } = entry
  const row: BillRow = { id, revision, kind: change.kind, at, actor, receipt, journal }
  if ('original' in change) row.original = change.original
  if (change.kind === 'preorder') {
    row.readyAt = change.readyAt
    row.open = true
  }
  const order = 'order' in change ? change.order : document?.order
  if (order) {
    row.market = order.market
    row.channel = order.channel
    row.settlement = order.settlement
  }
  if (document) {
    row.number = document.number
    row.amount = document.totals.payable
    row.due = document.due
    if (document.kind === 'credit' && order?.settlement === 'cash') row.refund = row.amount
    if (['invoice', 'supply'].includes(document.kind) && order?.settlement === 'credit') row.outstanding = row.amount - (document.advance ?? 0)
  }
  return row
}

// Only source rows carry the adjusted debt. Note rows retain their own value.
export function billingRows(entries: BillEntry[]) {
  const rows = entries.map(summary)
  const byId = new Map(rows.map(row => [row.id, row]))
  for (const row of rows) {
    const source = row.original && byId.get(row.original)
    if (!source) continue
    if (row.kind === 'fulfil' || row.kind === 'cancel') source.open = false
    if (row.amount && source.outstanding !== undefined && (row.kind === 'credit' || row.kind === 'debit')) {
      source.outstanding += row.kind === 'credit' ? -row.amount : row.amount
    }
  }
  return rows
}
