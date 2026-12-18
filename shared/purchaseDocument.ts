import type { MaterialItem } from './materialCatalog'
import { captureHeader } from './purchaseDocumentFields'
import { tableHeader } from './purchaseDocumentPrices'
import { catalogMatch, readRow } from './purchaseDocumentRows'

export type DocumentKind = 'quote' | 'indent' | 'order' | 'invoice'
export type DocumentDraft = {
  supplier?: string
  reference?: string
  date?: string
  validUntil?: string
  neededBy?: string
  notes?: string
  lines: {
    code: string
    quantity: number
    amount?: number
    tax?: number
    lot?: string
    expiry?: string
  }[]
  warnings: string[]
  total?: number
}

function normalized(text: string, warn: (text: string) => void) {
  if (text.length > 512) {
    warn('row too long to read. Check it manually.')
    return ''
  }
  return text.normalize('NFKC').replace(/[‐‑‒–—]/g, '-').replace(/[¦│]/g, '|').replace(/\s+/g, ' ').trim()
}

function checkTotals(draft: DocumentDraft) {
  if (draft.total === undefined) return
  if (draft.lines.some(line => line.amount === undefined)) {
    draft.warnings.push('The document total cannot be verified until every net line amount is entered.')
    return
  }
  const total = draft.lines.reduce((sum, line) => sum + (line.amount ?? 0) + (line.tax ?? 0), 0)
  if (total !== draft.total) draft.warnings.push('The document total differs from the extracted amounts and tax. Check for missing lines, discounts or charges.')
}

function checkFields(draft: DocumentDraft, kind: DocumentKind) {
  if (!draft.lines.length) draft.warnings.push('No material rows matched. Enter the items manually or correct the source text.')
  if (kind === 'indent') return
  if (!draft.supplier) draft.warnings.push('Select the supplier. Use a Supplier or Vendor label in the source text.')
  if (kind !== 'order' && (!draft.reference || !draft.date)) draft.warnings.push('Check the document number and date.')
  checkTotals(draft)
}

function scan(draft: DocumentDraft, rows: string[], kind: DocumentKind, items: readonly MaterialItem[]) {
  const find = catalogMatch(items)
  const metadata = captureHeader(draft, kind)
  let header: ReturnType<typeof tableHeader>
  for (const [i, raw] of rows.entries()) {
    const warn = (issue: string) => draft.warnings.push('Row ' + (i + 1) + ' · ' + issue)
    const text = normalized(raw, warn)
    if (!text || metadata(text)) continue
    const labels = tableHeader(text)
    if (labels) {
      header = labels
      continue
    }
    const line = readRow(text, kind, find, header, warn)
    if (!line) continue
    if (draft.lines.length === 100) {
      warn('more than 100 materials found. Review and split this document manually.')
      break
    }
    draft.lines.push(line)
  }
}

// Only structured draft fields leave this parser. Document text is never a command.
export function parsePurchaseDocument(text: string, kind: DocumentKind, items: readonly MaterialItem[]): DocumentDraft {
  const draft: DocumentDraft = { lines: [], warnings: [] }
  if (text.length > 100_000) {
    draft.warnings.push('Use a smaller document with up to 100,000 characters.')
    return draft
  }
  scan(draft, text.split(/\r\n|[\r\n\f]/), kind, items)
  checkFields(draft, kind)
  if (draft.warnings.length > 16) {
    const count = draft.warnings.length - 16
    draft.warnings.splice(14, count, 'Review ' + count + ' more issues against the original file.')
  }
  return draft
}
