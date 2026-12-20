import type { SettlementFields } from '../../../shared/billPrompt'
import { billReferenceKey } from '../../../shared/materialBills'
import type { InventoryView } from '../../../shared/inventory'
import type { BillLine } from '../../../shared/materialBills'
import {
  availableCredit, returnableQuantity, returnCredit, settlementInputSchema, type SettlementInput,
} from '../../../shared/materialSettlement'
import { money } from '../../format'
import type { BillAccount } from './accounts'
import { scaled } from './billDraft'

export type Action = SettlementInput['action']
export type Context = { account: BillAccount; view: InventoryView; suggestion?: SettlementFields }
export const titles = { payment: 'Payment', credit: 'Credit note', return: 'Supplier return' }
export const matchedRestriction = 'Stock returns are unavailable on invoices matched to site deliveries.'
export const matchedGuidance = 'For invoices matched to site deliveries, post and return stock through Books → Payables.'
export const managedRestriction = 'The Owner manages this invoice in Books → Payables.'

export function settlementTitle(entry: SettlementInput) {
  return entry.action === 'credit' && entry.debit ? 'Debit note' : titles[entry.action]
}

export function lotName(line: BillLine) {
  return [line.name, line.code, line.lot && 'Lot ' + line.lot].filter(Boolean).join(' · ')
}

export function settlementRestriction(context: Context, action: Action) {
  if (context.account.bill.managed) return managedRestriction
  if (action === 'return' && context.account.bill.matched) return matchedGuidance
  return blocked(context, action)
}

export function blocked({ account, view }: Context, action: Action) {
  const { bill, entries, balance } = account
  if (action === 'payment' && !balance.due) return 'This invoice has no outstanding balance.'
  if (action === 'credit' && !availableCredit(bill, entries)) return 'This invoice has already been credited in full.'
  if (action === 'return' && (bill.matched || !bill.lines.some(line => returnableQuantity(view, line.receiptId) > 0))) {
    return 'No units of this delivery remain free to return. Check stock and any pending reports.'
  }
}

export function startSettlement({ account, view, suggestion }: Context, action: Action, date: string, pending?: SettlementInput) {
  if (!pending && suggestion) return suggestedDraft(account, action, suggestion)
  const first = account.bill.lines.find(line => returnableQuantity(view, line.receiptId) > 0)
  const lot = pending?.action === 'return' ? pending : undefined
  return {
    action, date: pending?.date ?? date, reason: pending?.reason ?? '', reference: pending?.reference ?? '',
    receiptId: lot?.receiptId ?? first?.receiptId ?? '', quantity: lot ? String(lot.quantity) : '',
    amount: pending ? (pending.amount / 100).toFixed(2) : '',
  }
}

function suggestedDraft({ bill }: BillAccount, action: Action, fields: SettlementFields) {
  const { date, reference, reason, lot, amount, quantity } = fields
  const matches = lot ? bill.lines.filter(line => line.lot && billReferenceKey(line.lot) === billReferenceKey(lot)) : []
  // A shared lot name is insufficient to choose one of several invoice lines.
  const receiptId = matches.length === 1 ? matches[0].receiptId : ''
  return { action, date, reference, reason: reason ?? '', receiptId, amount: amount ?? '', quantity: receiptId ? quantity ?? '' : '' }
}

export type Draft = ReturnType<typeof startSettlement>

export function reviewSettlement({ account: { bill, entries, balance }, view }: Context, draft: Draft, operationId: string, today: string) {
  if (bill.managed) return managedRestriction
  const { action, reference, date, reason, receiptId } = draft
  if (date < bill.invoiceDate || date > today) return 'Choose a date from the invoice date through today.'
  const input = { operationId, billId: bill.operationId, action, reference, date, reason: reason.trim() || undefined }
  let result
  if (action === 'return') {
    if (bill.matched) return matchedRestriction
    const line = bill.lines.find(item => item.receiptId === receiptId)
    const quantity = scaled(draft.quantity, 0)
    if (!line || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > returnableQuantity(view, receiptId)) {
      return 'Enter whole grams or units within the returnable quantity for this lot.'
    }
    const amount = returnCredit(line, quantity, entries, bill)
    result = settlementInputSchema.safeParse({ ...input, receiptId, quantity, amount })
  } else {
    const amount = scaled(draft.amount, 2)
    const max = action === 'payment' ? balance.due : availableCredit(bill, entries)
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > max) {
      return 'Enter a positive amount up to ' + money(max) + ' with at most two decimal places.'
    }
    result = settlementInputSchema.safeParse({ ...input, amount })
  }
  return result.success ? result.data : 'Check the reference, date and reason.'
}
