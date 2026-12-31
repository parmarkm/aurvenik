import { invoiceOrder, validateIdentity } from './pickup'
import { journal, missingAccounts } from '../billingJournal'
import { CompanyError } from '../company'
import { issue } from './issue'
import { note } from './notes'
import { saleFacts } from './orders'
import { billingPolicy, billingRows } from './rows'
import { billDraftSchema, check, type BillChange, type BillDraft, type Policy, type Terms } from './schema'
import type { BillDocument, BillingContext, Proposal } from './types'

function setup(ctx: BillingContext, policy: Policy, current?: Policy): Proposal {
  const { mapping, terms } = policy
  if (current) {
    const roles = Object.keys(current.mapping) as (keyof Policy['mapping'])[]
    check(roles.every(role => mapping[role] === current.mapping[role]), 'Keep the approved chart mapping.')
    const addClearing = (['upi', 'card', 'advance'] as const).some(role => !!mapping[role] && !current.mapping[role])
    check(addClearing || terms.advance !== current.terms.advance || terms.days !== current.terms.days,
      'These terms are already saved.')
  }
  return { accounts: missingAccounts(ctx.books, mapping), terms }
}

function posted(ctx: BillingContext, policy: Policy, document: BillDocument): Proposal {
  const entry = journal(ctx.books, policy.mapping, { ...document, settlement: document.order.settlement })
  return { document, journal: entry }
}

function preorder(ctx: BillingContext, { order, readyAt }: Extract<BillChange, { kind: 'preorder' }>, terms: Terms) {
  check(Date.parse(readyAt) > Date.parse(ctx.now), 'Enter a future pickup time.')
  if (ctx.pickup) {
    validateIdentity(ctx.pickup.identity, ctx.pickup.rules)
    check(order.market === 'retail' && order.channel === 'takeaway' && order.settlement === 'cash' && !order.receipt,
      'Choose retail pickup without an existing receipt.')
  }
  saleFacts(ctx, order, !ctx.pickup || !!order.buyer)
  return { order, terms }
}

function reservation(ctx: BillingContext, original: string, issuing = false) {
  const row = ctx.entries.find(e => e.id === original)
  check(row && row.change.kind === 'preorder' && row.terms, 'Choose the original pre-order.')
  check(billingRows(ctx.entries).find(e => e.id === original)?.open, 'This pre-order is already closed.')
  return { order: issuing ? invoiceOrder(row, ctx.completion) : row.change.order, terms: row.terms }
}

export function advanceEstimate(ctx: BillingContext, original: string) {
  const { order, terms } = reservation(ctx, original)
  check(terms.advance !== 'none', 'This pre-order has no advance in its booked terms.')
  return issue(ctx, order, terms).totals.payable
}

function fulfil(ctx: BillingContext, policy: Policy, original: string): Proposal {
  const request = reservation(ctx, original, true)
  const advance = ctx.preorderAdvance ?? 0
  const document = issue(ctx, request.order, request.terms)
  check(advance <= document.totals.payable, 'The received advance exceeds the current invoice. Review the price before fulfilment.')
  return { ...request, ...posted(ctx, policy, { ...document, ...(advance && { advance }) }) }
}

function propose(ctx: BillingContext, change: BillChange): Proposal {
  const policy = billingPolicy(ctx.entries)
  if (change.kind === 'setup') return setup(ctx, change.policy, policy)
  check(policy, 'Set up billing accounts and terms first.')
  if (change.kind === 'preorder') return preorder(ctx, change, policy.terms)
  if (change.kind === 'cancel') return { ...reservation(ctx, change.original), ...(ctx.preorderAdvance && { advance: ctx.preorderAdvance }) }
  if (change.kind === 'fulfil') return fulfil(ctx, policy, change.original)
  if (change.kind === 'credit' || change.kind === 'debit') return posted(ctx, policy, note(ctx, change))
  const request = { order: change.order, terms: policy.terms }
  return { ...request, ...posted(ctx, policy, issue(ctx, request.order, request.terms)) }
}

function current(ctx: BillingContext, { id, companyId, revision }: BillDraft) {
  if (ctx.books.company?.id !== companyId || ctx.tax.company?.id !== companyId ||
    (ctx.counterSeries?.revision ?? ctx.entries.length) !== revision || ctx.entries.some(e => e.id === id || e.companyId !== companyId)) {
    throw new CompanyError('Reload billing and review the current records.', 409)
  }
}

export function previewBilling(ctx: BillingContext, draft: BillDraft): Proposal {
  const parsed = billDraftSchema.safeParse(draft)
  check(parsed.success, 'Check the sales order, terms and billing details.')
  current(ctx, parsed.data)
  try {
    return propose(ctx, parsed.data.change)
  } catch (error) {
    if (error instanceof RangeError) throw new CompanyError(error.message, 400)
    throw error
  }
}
