import { isDeepStrictEqual } from 'node:util'
import type { BillDocument, BillDraft, BillEntry, BillingContext, BillingPreview } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import { appendAccounts, appendBillingJournal } from '../books'
import { cancelPreorder, issueBilledSale, reservePreorder } from '../checkout'
import { quantities, readyDay } from './allocation'
import { append, type Writer } from './rows'

async function issue(tx: Writer, entry: BillEntry, document: BillDocument, context: BillingContext) {
  const { order, result } = document
  const { change, actor, at, id } = entry
  const sale = context.receipt ?? await issueBilledSale(tx, {
    orderId: change.kind === 'fulfil' ? change.original : id,
    service: order.channel === 'dine-in' ? 'Dine in' : 'Takeaway',
    items: quantities(order), totals: result.lines.map(line => line.supplier),
    advance: document.advance,
    credit: order.settlement === 'credit' && document.advance !== document.totals.payable,
    preorder: change.kind === 'fulfil',
  }, actor, new Date(at))
  if (sale.total !== document.totals.payable) throw new CompanyError('Check the receipt and document totals.', 409)
  return { receipt: sale.number, batches: sale.batches }
}

async function operational(tx: Writer, entry: BillEntry, context: BillingContext) {
  const { id, at, change, document } = entry
  if (change.kind === 'issue' || change.kind === 'fulfil') {
    if (!document) throw new CompanyError('Review the fiscal document.', 400)
    return issue(tx, entry, document, context)
  }
  if (change.kind === 'preorder') {
    const day = readyDay(change.readyAt)
    const batches = await reservePreorder(tx, id, quantities(change.order), day, new Date(at))
    return { batches }
  }
  if (change.kind === 'cancel') await cancelPreorder(tx, change.original)
  return { batches: undefined }
}

async function accounting(tx: Writer, entry: BillEntry, { books }: BillingContext, preview: BillingPreview) {
  const { id, companyId, actor, at } = entry
  if (preview.accounts?.length) await appendAccounts(tx, books, preview.accounts, actor, at)
  if (!preview.journal) {
    if (entry.document) throw new CompanyError('Review the sales journal.', 400)
    return
  }
  const input = { id, companyId, revision: books.revision, change: preview.journal }
  const journal = await appendBillingJournal(tx, input, actor, at)
  return journal.revision
}

export async function post(
  tx: Writer, input: BillDraft, actor: string, context: BillingContext, preview: BillingPreview,
) {
  const { terms, document, proof } = preview
  const entry = { ...input, ...(context.pickup && { pickup: context.pickup }), actor, at: context.now, revision: input.revision + 1, terms, document }
  const effects = await operational(tx, entry, context)
  if (!isDeepStrictEqual(preview.batches ?? [], effects.batches ?? [])) {
    throw new CompanyError('The selected batches changed. Review the order again.', 409)
  }
  const journal = await accounting(tx, entry, context, preview)
  return append(tx, { ...entry, ...effects, journal }, proof)
}
