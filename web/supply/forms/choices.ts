import { formatQuantity, type SupplyBook, type SupplyDelivery, type TrialIssue } from '../../../shared/supply'
import type { SupplyIntent } from '../../../shared/supplyPrompt'

export type Context = { book: SupplyBook; siteId: string; intent: SupplyIntent }
export type Item = SupplyBook['items'][number]
export type Choice = { value: string; label: string }

export function material(book: SupplyBook, code: string) {
  const item = book.items.find(row => row.code === code)
  if (!item) throw new Error('Select a material from this catalogue.')
  return item
}

export function deliveries({ book, siteId }: Context, purpose: 'issue' | 'invoice') {
  const lots = new Map(book.lots.filter(lot => lot.siteId === siteId).map(lot => [lot.receiptId, lot]))
  return book.entries.flatMap(({ siteId: site, operationId, change }) => {
    const lot = lots.get(operationId)
    if (site !== siteId || !lot || change.action !== 'delivery') return []
    const quantity = purpose === 'issue' ? lot.available : lot.unbilled
    if (quantity <= 0 || (purpose === 'issue' && lot.expired)) return []
    const item = material(book, change.code)
    return [{ ...deliveryChoice(operationId, change, item, quantity), item, quantity, delivery: change }]
  })
}

function deliveryChoice(value: string, line: SupplyDelivery, item: Item, quantity: number) {
  const label = [line.reference, line.lot, item.name, line.supplier, formatQuantity(quantity, item.kind)].join(' · ')
  return { value, label }
}

type Delivery = ReturnType<typeof deliveries>[number]

export function preferred(rows: Delivery[], { code, reference }: SupplyIntent) {
  if (!code && !reference) return
  const candidates = rows.filter(({ delivery }) => (!code || delivery.code === code)
    && (!reference || delivery.reference.toLowerCase() === reference.toLowerCase()))
  if (candidates.length === 1) return candidates[0]
}

function issueChoice(value: string, line: TrialIssue, delivery: SupplyDelivery, item: Item) {
  const label = [line.trial, item.name, delivery.reference, delivery.lot,
    formatQuantity(line.quantity, item.kind), '#' + value.slice(0, 8)].join(' · ')
  return { value, label, item, issue: line }
}

export function openIssues({ book, siteId, intent }: Context) {
  const done = new Set<string>()
  const received = new Map<string, SupplyDelivery>()
  for (const { change, operationId, siteId: site } of book.entries) {
    if (site !== siteId) continue
    if (change.action === 'delivery') received.set(operationId, change)
    if (change.action === 'reconcile') done.add(change.issueId)
  }
  return book.entries.flatMap(({ operationId, change, siteId: site }) => {
    if (site !== siteId || change.action !== 'issue' || done.has(operationId)) return []
    if (intent.runId && change.runId !== intent.runId) return []
    const source = received.get(change.receiptId)
    if (!source) return []
    return [issueChoice(operationId, change, source, material(book, source.code))]
  })
}
