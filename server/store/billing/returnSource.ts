import { isDeepStrictEqual } from 'node:util'
import { documentTotals } from '../../../modules/tax/index'
import { billingPolicy, type BillDocument, type BillEntry, type BillingContext } from '../../../shared/billing'
import { hasBillingJournal, type Mapping } from '../../../shared/billingJournal'
import { CompanyError } from '../../../shared/company'
import type { Sale } from '../../../shared/contracts'
import type { ReturnView } from '../../../shared/returns'
import { receiptTender } from '../../../shared/tender'
import { readRetailSale } from '../checkout'
import { snapshot } from './review'
import type { Reader } from './rows'

function mismatch(): never {
  throw new CompanyError('The receipt, bill or journal does not match. Ask the Owner to review Billing.', 409)
}

function posted(ctx: BillingContext, mapping: Mapping, entry: BillEntry) {
  const { document: doc, id, journal, companyId } = entry
  if (!doc?.result || !doc.order || !doc.facts || !doc.totals || !doc.number || companyId !== ctx.books.company?.id) mismatch()
  if (doc.original && doc.kind !== 'credit') mismatch()
  if (doc.order.settlement !== 'cash' || doc.advance || doc.date > ctx.today) mismatch()
  try {
    if (!isDeepStrictEqual(doc.totals, documentTotals(doc.result.lines, false))) mismatch()
    if (!hasBillingJournal(ctx.books, mapping, { ...doc, settlement: 'cash' }, id, journal)) mismatch()
  } catch (error) {
    if (error instanceof RangeError) mismatch()
    throw error
  }
  return doc
}

function original(ctx: BillingContext, mapping: Mapping, receipt: number, outletId: string) {
  const issue = ctx.entries.find(row => row.receipt === receipt)
  if (!issue) throw new CompanyError('No issued bill found. Use Bill a receipt for an eligible unbilled sale first.', 400)
  const { change } = issue
  if (change.kind !== 'issue' || change.order.market !== 'retail' || change.order.settlement !== 'cash' ||
      ['zomato', 'swiggy'].includes(change.order.channel)) {
    throw new CompanyError('Choose a completed, paid retail sale. Refer other orders to the Owner.', 400)
  }
  if (ctx.outletId !== outletId || change.order.siteId !== outletId) {
    throw Object.assign(new Error('Use the original selling outlet.'), { statusCode: 403 })
  }
  const doc = posted(ctx, mapping, issue)
  if (doc.kind !== 'invoice' && doc.kind !== 'supply' || !isDeepStrictEqual(doc.order, change.order)) mismatch()
  if (doc.result.site?.id !== outletId || doc.facts.siteId !== outletId || doc.order.receipt && doc.order.receipt !== receipt) mismatch()
  if (doc.facts.reference !== doc.number || doc.facts.date !== doc.date || !doc.result.registration?.gstin) mismatch()
  return { issue, doc }
}

function checkLine(doc: BillDocument, index: number, sale: Sale) {
  const { productId, quantity } = doc.order.lines[index]
  const parts = sale.lines.filter(row => row.productId === productId)
  const name = doc.facts.lines[index]?.item
  const line = doc.result.lines[index]
  if (!name || parts.some(part => part.name !== name) || !line || line.base <= 0) mismatch()
  if (parts.reduce((sum, part) => sum + part.quantity, 0) !== quantity) mismatch()
  if (parts.reduce((sum, part) => sum + part.price * part.quantity - (part.discount ?? 0), 0) !== line.supplier) mismatch()
  return { name, quantity }
}

function receiptView(sale: Sale, issue: BillEntry, doc: BillDocument, credits: string[]): ReturnView {
  const { number: receipt, createdAt: soldAt, total, fiscal } = sale
  if (sale.membership || sale.advance) throw new CompanyError('Refer member and advance refunds to the Owner for separate review.', 400)
  const tender = receiptTender(sale)
  if (!tender || total !== doc.totals.payable || !isDeepStrictEqual(tender, receiptTender({ total, tender: doc.tender }))) mismatch()
  if (!isDeepStrictEqual(issue.batches ?? [], sale.batches ?? []) || !!fiscal !== !!doc.counter) mismatch()
  if (fiscal && (fiscal.number !== doc.number || fiscal.kind !== doc.kind || fiscal.date !== doc.date ||
      fiscal.base !== doc.totals.base || !isDeepStrictEqual(fiscal.tax, doc.totals.tax))) mismatch()
  if (!Array.isArray(sale.lines) || !Array.isArray(doc.order.lines) || !Array.isArray(doc.facts.lines)) mismatch()
  if (new Set(doc.order.lines.map(row => row.productId)).size !== doc.order.lines.length ||
      new Set(sale.lines.map(row => row.productId)).size !== doc.order.lines.length ||
      doc.result.lines.length !== doc.order.lines.length) mismatch()
  const lines = doc.order.lines.map((_, i) => checkLine(doc, i, sale))
  const batches = sale.batches?.map(({ batch, quantity }) => ({ batch, quantity }))
  const base = doc.totals.base
  return {
    receipt, soldAt, total, invoice: doc.number, outlet: doc.result.site.code, lines,
    ...(batches?.length && { batches }), tender, base, tax: total - base, credits,
  }
}

// Several notes can exhaust one line. Compare every original tax component
// as well as base and gross before treating that liability as fully credited.
function fullyCredited(doc: BillDocument, notes: BillDocument[]) {
  return doc.result.lines.every((line, index) => {
    const parts = notes.filter(note => note.sourceLine === index + 1).map(note => note.totals)
    if (!parts.length) return false
    try {
      return isDeepStrictEqual(documentTotals(parts, false), documentTotals([line], false))
    } catch (error) {
      if (error instanceof RangeError) mismatch()
      throw error
    }
  })
}

function existingCredits(ctx: BillingContext, mapping: Mapping, issue: BillEntry, doc: BillDocument) {
  const rows = ctx.entries.filter(row => 'original' in row.change && row.change.original === issue.id)
  const notes = rows.map(row => {
    const note = posted(ctx, mapping, row)
    const { change } = row
    if (note.result.site?.id !== doc.result.site.id || note.result.registration?.gstin !== doc.result.registration.gstin) mismatch()
    if (change.kind !== 'credit' || note.kind !== 'credit' || note.original !== doc.number || note.originalDate !== doc.date ||
        note.sourceLine !== change.line || note.totals.base !== change.amount || !doc.result.lines[change.line - 1]) mismatch()
    return note
  })
  if (notes.length && !fullyCredited(doc, notes)) {
    throw new CompanyError('This bill is partially credited. Ask the Owner to review the existing adjustments.', 409)
  }
  return { credits: notes.map(note => note.number), creditIds: rows.map(row => row.id) }
}

export async function retailSource(tx: Reader, now: Date, receipt: number, outletId: string) {
  const ctx = await snapshot(tx, now)
  const mapping = billingPolicy(ctx.entries)?.mapping
  if (!mapping) throw new CompanyError('Set up the billing accounts first.', 400)
  const { issue, doc } = original(ctx, mapping, receipt, outletId)
  const sale = await readRetailSale(tx, receipt)
  if (!sale || sale.number !== receipt) mismatch()
  const { credits, creditIds } = existingCredits(ctx, mapping, issue, doc)
  const view = receiptView(sale, issue, doc, credits)
  const revision = [ctx.today, ctx.books.revision, ctx.entries.length, issue.id, creditIds, sale.operationId, view]
  return {
    company: issue.companyId, issueId: issue.id, orderId: sale.operationId, creditIds, view, revision,
    ctx, doc, mapping,
  }
}
