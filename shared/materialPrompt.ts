import { materialIssueSchema } from './materialIssue'
import { materialReceiptPrompt } from './materials'
import { ingredientInputSchema } from './recipes'
import type { MaterialKind } from './inventory'

export type BillTarget = {
  action: 'new' | 'list' | 'print' | 'payment' | 'credit' | 'return' | 'payables'; search?: string; item?: string; supplier?: string; invoiceNumber?: string
}
export type MaterialAction =
  | { action: 'receive' }
  | { action: 'issue'; kind: MaterialKind; name: string; quantity: number; reason: string }
  | { action: 'add'; kind: MaterialKind; name: string }
  | { action: 'view' | 'edit'; item: string }
  | { action: 'catalog' | 'low' | 'expired'; kind?: MaterialKind }
  | { action: 'bills'; target: BillTarget }

function billRequest(text: string): BillTarget | undefined {
  if (/^(?:show|list|view) (?:supplier balances|payables|accounts payable)$/i.test(text)) return { action: 'payables' }
  const settlement = /^(?:record )?(payment|credit note|return stock|return) for (?:purchase bill|supplier invoice) (.{1,64}?)(?: from (.{1,120}))?$/i.exec(text)
  if (settlement && !/(?:;|\band\s+(?:sell|return|pay|confirm|post|record)\b)/i.test(text)) {
    const verb = settlement[1].toLowerCase()
    const action = verb === 'payment' ? 'payment' : verb === 'credit note' ? 'credit' : 'return'
    return { action, invoiceNumber: settlement[2], supplier: settlement[3] }
  }
  const create = /^(?:new|record|add|enter) (?:purchase bill|supplier invoice)(?: from (.{1,120}?)(?: (?:invoice|number) (.{1,64}))?)?$/i.exec(text)
  if (create) return { action: 'new', supplier: create[1], invoiceNumber: create[2] }
  const list = /^(?:show|list|view) (?:purchase bills|supplier invoices)(?: (?:for|from) (.{1,120}))?$/i.exec(text)
  if (list) return { action: 'list', search: list[1] }
  const print = /^(?:print|reprint) (?:purchase bill|supplier invoice) (.{1,64})$/i.exec(text)
  if (print) return { action: 'print', invoiceNumber: print[1] }
}

function issueRequest(query: string): MaterialAction | undefined {
  const issue = /^issue (.+?) because (.+)$/iu.exec(query)
  if (issue) {
    const quantity = materialReceiptPrompt('Receive ' + issue[1])
    const reason = materialIssueSchema.shape.reason.safeParse(issue[2])
    if (quantity && reason.success && !/(?:;|\band (?:add|receive|pay|sell|issue|confirm|post|delete)\b)/i.test(query)) {
      return { action: 'issue', ...quantity, reason: reason.data }
    }
    return
  }
}

export function materialPrompt(text: string): MaterialAction | undefined {
  const query = text.trim().replace(/\s+/g, ' ')
  if (/^(?:show|view|open) material (?:stock|history)$/i.test(query)) return
  if (/^receive materials?$/i.test(query)) return { action: 'receive' }
  if (/^issue /i.test(query)) return issueRequest(query)
  const target = billRequest(query)
  if (target) return { action: 'bills', target }
  if (/^(?:show|list|open) (?:the )?(?:materials?|material catalo(?:g|gue))$/i.test(query)) return { action: 'catalog' }
  const group = /^(?:show|list|open) (?:the )?(expired )?(ingredients|packaging)$/i.exec(query)
  if (group) return {
    action: group[1] ? 'expired' : 'catalog', kind: group[2].toLowerCase() === 'ingredients' ? 'ingredient' : 'packaging',
  }
  if (/^(?:show|list) (?:low stock materials|low stock|materials to reorder)$/i.test(query)) return { action: 'low' }
  if (/^(?:show|list) expired materials$/i.test(query)) return { action: 'expired' }
  const add = /^(?:add|create|new) (?:a |an )?(?:new )?(ingredient|packaging|material)(?: (.+))?$/i.exec(query)
  const view = /^(show|trace|view|edit|update) (?:material(?: stock for)?|stock (?:of|for)|usage of|ingredient) (.+)$/i.exec(query)
  const value = add?.[2] ?? view?.[2]
  if (value && (!ingredientInputSchema.shape.name.safeParse(value).success || /(?:;|\band (?:add|receive|pay|sell|confirm|post|delete)\b)/i.test(value))) return
  if (add) return { action: 'add', kind: add[1].toLowerCase() === 'packaging' ? 'packaging' : 'ingredient', name: add[2] ?? '' }
  if (view) return { action: /^(edit|update)$/i.test(view[1]) ? 'edit' : 'view', item: view[2] }
}

export function mentionsMaterialRequest(text: string) {
  return /\b(?:materials?|supplier balances?|payables?|credit notes?|supplier invoices?|purchase bills?|stock of|gtin|hsn)\b|^(?:add|create|new|trace|edit) (?:an? |new )?ingredient\b|^(?:issue|receive)\b.*\b(?:g|kg|units?) of\b/i.test(text.trim())
}
