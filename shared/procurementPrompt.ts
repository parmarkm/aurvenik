import { materialReceiptPrompt } from './materials'
import type { DocumentKind } from './purchaseDocument'

type Ref = { kind: 'indent' | 'quote' | 'order'; number: number }
type Command =
  | { action: 'suppliers' | 'supplier'; name: string }
  | { action: 'purchasing'; tab?: Ref['kind'] }
  | { action: 'low' }
  | { action: 'indent'; item?: ReturnType<typeof materialReceiptPrompt> }
  | { action: 'document'; kind: DocumentKind }
  | { action: 'quote' | 'order'; supplier?: string; source?: Ref }
  | { action: 'show' | 'close' | 'receive' | 'print'; source: Ref }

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
  const order = /^(?:new|create|issue) (?:po|purchase order) (?:from|for) (Q|IND)-(\d+)$/i.exec(text)
  if (order) return { action: 'order', source: reference(order[1], order[2]) }
}

function draft(text: string): Command | undefined {
  const indent = /^(?:new|raise|create) (?:purchase )?indent(?: for (.+))?$/i.exec(text)
  if (indent) {
    if (!indent[1]) return { action: 'indent' }
    if (/^low stock$/i.test(indent[1])) return { action: 'low' }
    const item = materialReceiptPrompt('Receive ' + indent[1])
    if (item) return { action: 'indent', item }
    return
  }
  const quote = /^(?:new|record|add|create) (?:quote|quotation)(?: from (.{1,120}?))?(?: for IND-(\d+))?$/i.exec(text)
  if (quote) return { action: 'quote', supplier: quote[1], source: quote[2] ? reference('IND', quote[2]) : undefined }
  const order = /^(?:new|create|issue) (?:po|purchase order)(?: (?:to|for) (.{1,120}))?$/i.exec(text)
  if (order) return { action: 'order', supplier: order[1] }
}

export function procurementPrompt(value: string): Command | undefined {
  const text = value.trim().replace(/\s+/g, ' ')
  if (/(?:;|\band (?:then |add|send|sell|receive|approve|post|pay|confirm|delete|issue|close)\b)/i.test(text)) return
  const supplier = /^(show|view|add|new|edit|update|register) supplier(?: (.{1,120}))?$/i.exec(text)
  if (supplier && !/^supplier (?:invoice|balances?)\b/i.test(text.slice(supplier[1].length + 1))) {
    return { action: /^(?:show|view)$/i.test(supplier[1]) ? 'suppliers' : 'supplier', name: supplier[2] ?? '' }
  }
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
  return withReference(text) ?? draft(text)
}

export function procurementAccess(intent: NonNullable<Command>) {
  if (intent.action === 'order' || intent.action === 'supplier' || intent.action === 'close') return 'reviewStock'
  if (intent.action === 'document' && intent.kind === 'order') return 'reviewStock'
  return 'production'
}
