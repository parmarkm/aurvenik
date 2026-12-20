import { MaterialError } from '../../../shared/materials'
import type { SupplyBook, TrialClose, TrialIssue } from '../../../shared/supply'

function originalLot(book: SupplyBook, siteId: string, receiptId: string) {
  const row = book.entries.find(entry => entry.siteId === siteId && entry.operationId === receiptId)
  if (row?.change.action !== 'delivery' || !row.change.accepted) {
    throw new MaterialError('Choose an accepted lot at this site.', 409)
  }
  return { kind: row.kind, name: row.name }
}

export function issue(book: SupplyBook, siteId: string, input: TrialIssue) {
  const lot = book.lots.find(row => row.siteId === siteId && row.receiptId === input.receiptId)
  if (!lot || lot.expired || input.quantity > lot.available) {
    throw new MaterialError('This lot does not have enough available stock at the selected site.', 409)
  }
  return originalLot(book, siteId, input.receiptId)
}

export function reconcile(book: SupplyBook, siteId: string, input: TrialClose) {
  const row = book.entries.find(entry => entry.siteId === siteId && entry.operationId === input.issueId)
  if (row?.change.action !== 'issue') throw new MaterialError('Choose an open issue at this site.', 409)
  if (book.entries.some(({ change }) => change.action === 'reconcile' && change.issueId === input.issueId)) {
    throw new MaterialError('This trial issue is already reconciled.', 409)
  }
  if (input.returned + input.discarded > row.change.quantity) {
    throw new MaterialError('Returned and discarded quantities exceed the amount issued.', 409)
  }
  // A verified return restores physical stock to its original lot, including its expiry and holds.
  return originalLot(book, siteId, row.change.receiptId)
}
