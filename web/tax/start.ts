import { activeThrough, type RuleDraft, type TaxBook, type TaxRecord, type TaxRule } from '../../shared/tax'
import type { TaxIntent } from '../../shared/taxPrompt'
import type { CheckDraft } from './check'

export type CartLine = { discount?: number; name: string; price: number; quantity: number; active: boolean }
export type Start =
  | { page: 'rules' | 'history'; issue?: string }
  | { page: 'rule'; initial: Partial<RuleDraft> }
  | { page: 'check'; initial: CheckDraft; copied?: boolean }
  | { page: 'saved'; entry: TaxRecord }

export function replace(row: TaxRule, patch?: Partial<RuleDraft>): Start {
  // New evidence is required even on an otherwise identical replacement.
  const fields = { ...row.rule, from: '', ...patch, replaces: row.id,
    authority: '', source: '', conditions: '', reviewer: '', example: '', jurisdiction: '' }
  if (fields.treatment !== 'taxable') Object.assign(fields, { cessBps: 0, reverse: false })
  return { page: 'rule', initial: fields }
}

function replacement(book: TaxBook, intent: TaxIntent): Start {
  const row = book.rules.find(rule => rule.revision === intent.number)
  if (!row || activeThrough(book, row) !== row.rule.through) {
    return { page: 'rules', issue: 'Choose an existing rule that has not already been replaced.' }
  }
  return replace(row, intent.rule)
}

export function fromCart(cart: CartLine[]): Start {
  if (!cart.length) return { page: 'rules', issue: 'Add items at the counter first or start a separate tax check.' }
  if (cart.length > 30 || cart.some(row => !row.active || !row.price)) {
    return { page: 'rules', issue: 'Check up to 30 available, priced items at a time.' }
  }
  const lines = cart.map(row => ({ item: row.name, amount: row.quantity * row.price, discount: row.discount ?? 0 }))
  return { page: 'check', copied: true, initial: { flow: 'sale', lines } }
}

function draft(book: TaxBook, intent: TaxIntent): Start {
  const id = (code?: string) => book.sites.find(row => row.code === code)?.id
  const siteId = id(intent.siteCode)
  const destinationId = id(intent.destinationCode)
  if ((intent.siteCode && !siteId) || (intent.destinationCode && !destinationId)) {
    return { page: 'rules', issue: 'Unknown site code. Check the operating sites in General and try again.' }
  }
  return intent.action === 'add' ? { page: 'rule', initial: { ...intent.rule, siteId } }
    : { page: 'check', initial: { ...intent.document, siteId, destinationId } }
}

export function start(book: TaxBook, intent: TaxIntent, cart: CartLine[]): Start {
  switch (intent.action) {
    case 'rules': case 'history': return { page: intent.action }
    case 'order': return fromCart(cart)
    case 'replace': return replacement(book, intent)
    case 'add': case 'check': return draft(book, intent)
    case 'explain': {
      const entry = book.checks.find(row => row.revision === intent.number)
      return entry ? { page: 'saved', entry } : { page: 'history', issue: 'That GST check was not found.' }
    }
  }
}
