import type { materialReceiptPrompt } from './materials'
import { purchaseDraft, type ProposedPurchase } from './procurementDraft'
import { supplierPrompt, type SupplierSuggestion } from './supplierPrompt'
import { reviewReason } from './reviewReason'
import type { DocumentKind } from './purchaseDocument'

type Ref = { kind: 'indent' | 'quote' | 'order'; number: number }
type Command =
  | { action: 'suppliers' | 'supplier'; name: string; suggestion?: SupplierSuggestion }
  | { action: 'purchasing'; tab?: Ref['kind'] }
  | { action: 'low' }
  | ({ action: 'indent'; item?: ReturnType<typeof materialReceiptPrompt> } & ProposedPurchase)
  | { action: 'document'; kind: DocumentKind }
  | ({ action: 'quote' | 'order'; supplier?: string; source?: Ref } & ProposedPurchase)
  | { action: 'show' | 'close' | 'receive' | 'print'; source: Ref; reason?: string }

function reference(prefix: string, number: string): Ref {
  const key = prefix.toUpperCase()
  return { kind: key === 'Q' ? 'quote' : key === 'IND' ? 'indent' : 'order', number: Number(number) }
}

function withReference(text: string): Command | undefined {
  const view = /^(show|open|view|close|print|receive invoice for) (IND|Q|PO)-(\d+)$/i.exec(text)
  if (view) {
    const source = reference(view[2], view[3])
    const verb = view[1].toLowerCase()
    if (verb.startsWith('receive')) return source.kind === 'order' ? { action: 'receive', source } : undefined
    return { action: verb === 'close' || verb === 'print' ? verb : 'show', source }
  }
}

function priced(text: string, proposal: ProposedPurchase): Command | undefined {
  if (/,|\bwith\b|\bat ₹| for (?!IND-|Q-)(?:[.\d]|minus )/i.test(text)) return
  const order = /^(?:new|create|issue) (?:po|purchase order) (?:from|for) (Q|IND)-(\d+)$/i.exec(text)
  if (order) {
    if (proposal.lines && order[1].toUpperCase() === 'Q') return
    return { action: 'order', source: reference(order[1], order[2]), ...proposal }
  }
  const quote = /^(?:new|record|add|create) (?:quote|quotation)(?: from (.{1,120}?))?(?: for IND-(\d+))?$/i.exec(text)
  if (quote) return { action: 'quote', supplier: quote[1], source: quote[2] ? reference('IND', quote[2]) : undefined, ...proposal }
  const direct = /^(?:new|create|issue) (?:po|purchase order)(?: (?:to|for) (.{1,120}))?$/i.exec(text)
  if (direct) return { action: 'order', supplier: direct[1], ...proposal }
}

function draft(text: string): Command | undefined {
  if (!/^(?:new|raise|create|record|add|issue) /i.test(text)) return
  if (/^(?:new|raise|create) (?:purchase )?indent for low stock$/i.test(text)) return { action: 'low' }
  const parsed = purchaseDraft(text)
  if (!parsed) return
  const { head, proposal } = parsed
  if (!/^(?:new|raise|create) (?:purchase )?indent$/i.test(head)) return priced(head, proposal)
  if (proposal.lines?.length === 1) return { action: 'indent', item: proposal.lines[0], terms: proposal.terms }
  return { action: 'indent', ...proposal }
}

function documentRequest(text: string): Command | undefined {
  if (!/^close /i.test(text)) return withReference(text)
  const parts = reviewReason(text)
  if (!parts || (parts.reason && parts.reason.length > 200)) return
  const command = withReference(parts.request)
  if (command?.action === 'close') return parts.reason ? { ...command, reason: parts.reason } : command
}

export function procurementPrompt(value: string): Command | undefined {
  if (value.length > 500 || /[;\p{Cc}\p{Cf}]/u.test(value)) return
  const text = value.trim().replace(/\s+/g, ' ')
  if (/\b(?:then|also)\b|\band (?:add|send|sell|receive|approve|post|pay|confirm|delete|issue|close|save|record|create)\b/i.test(text)) return
  const supplier = supplierPrompt(text)
  if (supplier) return supplier
  if (/^(?:show|list|open) suppliers$/i.test(text)) return { action: 'suppliers', name: '' }
  if (/^(?:open|show) purchasing$/i.test(text)) return { action: 'purchasing' }
  const list = /^(?:open|list|show|view) (indents|purchase indents|quotations|quotes|purchase orders)$/i.exec(text)
  if (list) {
    const name = list[1].toLowerCase()
    return { action: 'purchasing', tab: name.endsWith('indents') ? 'indent' : name.startsWith('q') ? 'quote' : 'order' }
  }
  const read = /^(?:read|scan|import) (?:a |an )?(invoice|supplier invoice|indent|quote|quotation|po|purchase order)$/i.exec(text)
  if (read) {
    const label = read[1].toLowerCase()
    const kind = label.includes('invoice') ? 'invoice' : label.startsWith('quot') ? 'quote' : label === 'indent' ? label : 'order'
    return { action: 'document', kind }
  }
  return documentRequest(text) ?? draft(text)
}

export function procurementAccess(intent: NonNullable<Command>) {
  if (intent.action === 'order' || intent.action === 'supplier' || intent.action === 'close') return 'reviewStock'
  if (intent.action === 'document' && intent.kind === 'order') return 'reviewStock'
  return 'production'
}
