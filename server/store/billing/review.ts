import { createHash } from 'node:crypto'
import { billingPolicy, billingRows, previewBilling, type BillDraft, type BillingContext,
  type BillingView } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import { defaultSettings, receiptInfo } from '../../../shared/settings'
import { readBooks, readPostingBooks } from '../books'
import { readCounterReceipts, readPaidSale } from '../checkout'
import { readMenu } from '../products'
import { readSettings } from '../settings'
import { readSaleTax, readTax } from '../tax'
import { tradingWindow } from '../tradingDay'
import { readMapping } from '../workforce'
import type { Access } from './access'
import { bookingAdvance } from './advanceRows'
import { allocation } from './allocation'
import type { PosPolicy } from '../../../shared/posBilling'
import { counterState, history, type Reader } from './rows'

async function walkIn(tx: Reader, number: number, today: string) {
  if (!Number.isSafeInteger(number) || number < 1 || number > 2147483647) {
    throw new CompanyError('Enter the receipt number.', 400)
  }
  const sale = await readPaidSale(tx, number)
  if (!sale || tradingWindow(new Date(sale.createdAt), '00:00').day !== today) {
    throw new CompanyError('Choose an unbilled paid receipt from today.', 400)
  }
  return sale
}

export async function companyIdOf(tx: Reader) {
  const { company } = await readBooks(tx)
  if (!company) throw new CompanyError('Record your legal company in General before billing.', 400)
  return company.id
}

export async function snapshot(tx: Reader, now: Date, number?: number): Promise<BillingContext> {
  const books = await readBooks(tx)
  if (!books.company) throw new CompanyError('Record your legal company in General before billing.', 400)
  const entries = await history(tx, books.company.id)
  const today = tradingWindow(now, '00:00').day
  if (number !== undefined && entries.some(entry => entry.receipt === number)) {
    throw new CompanyError('This receipt is already billed. Reprint the original document.', 409)
  }
  return {
    today, now: now.toISOString(), books, entries,
    menu: await readMenu(tx), tax: await readTax(tx),
    info: receiptInfo({ ...defaultSettings, ...await readSettings(tx) }),
    outletId: (await readMapping(tx))?.outletId,
    receipt: number === undefined ? undefined : await walkIn(tx, number, today),
  }
}

export async function counterSnapshot(tx: Reader, now: Date, policy: PosPolicy): Promise<BillingContext> {
  const today = tradingWindow(now, '00:00').day
  return {
    today, now: now.toISOString(), info: policy.info, menu: await readMenu(tx),
    outletId: (await readMapping(tx))?.outletId, books: await readPostingBooks(tx),
    tax: await readSaleTax(tx, policy.config.siteId),
    ...await counterState(tx, policy.companyId, policy.gstin, today),
  }
}

export type ReadDraftAllocations = (tx: Pick<Reader, 'select'>, company: string, invoice?: string) =>
  Promise<Map<string, { held: number; cleared: number }>>

async function outstandingRows(entries: BillingContext['entries'], tx: Reader, company: string, readDrafts?: ReadDraftAllocations) {
  const rows = billingRows(entries)
  if (!readDrafts) return rows
  const balances = await readDrafts(tx, company)
  return rows.map(row => {
    const cleared = balances.get(row.id)?.cleared ?? 0
    return row.outstanding !== undefined && cleared ? { ...row, outstanding: row.outstanding - cleared } : row
  })
}

async function checkDraftCredit(tx: Reader, input: BillDraft, ctx: BillingContext, total?: number, readDrafts?: ReadDraftAllocations) {
  if (!readDrafts || input.change.kind !== 'credit' || !total) return
  const { original } = input.change
  const balance = (await readDrafts(tx, input.companyId, original)).get(original)
  if (!balance || !(balance.held || balance.cleared)) return
  const outstanding = billingRows(ctx.entries).find(row => row.id === original)?.outstanding ?? 0
  if (total > outstanding - balance.held - balance.cleared) {
    throw new CompanyError('The credit exceeds the balance after pending or cleared demand drafts.', 409)
  }
  return balance
}

export async function register(tx: Reader, now: Date, number?: number, readDrafts?: ReadDraftAllocations): Promise<BillingView> {
  const { today, books, menu, entries, receipt, tax, outletId } = await snapshot(tx, now, number)
  const billed = new Set(entries.map(row => row.receipt))
  const receipts = await readCounterReceipts(tx, today)
  return {
    unbilled: receipts.filter(row => !billed.has(row.number)),
    companyId: books.company!.id, revision: entries.length, today, sites: tax.sites, menu,
    rows: await outstandingRows(entries, tx, books.company!.id, readDrafts), policy: billingPolicy(entries), receipt, outletId,
  }
}

// The server reconstructs the reviewed proposal on approval. Bind the day,
// the operator and the versions behind the amounts, never a ticking clock.
export async function review(tx: Reader, now: Date, input: BillDraft, access: Access, readDrafts?: ReadDraftAllocations, scoped?: BillingContext) {
  const number = input.change.kind === 'issue' ? input.change.order.receipt : undefined
  const context = scoped ?? await snapshot(tx, now, number)
  if (input.change.kind === 'fulfil' || input.change.kind === 'cancel') {
    context.preorderAdvance = await bookingAdvance(tx, input.companyId, input.change.original)
  }
  const assessed = previewBilling(context, input)
  const draftBalance = await checkDraftCredit(tx, input, context, assessed.document?.totals.payable, readDrafts)
  const decisions: unknown[] = []
  const output = { ...assessed, batches: await allocation(tx, input, context, assessed, value => decisions.push(value)) }
  const { books, menu, tax, today, outletId } = context
  const source = [access, input, today, outletId, books.revision, tax.revision, menu.revision, output, ...decisions, ...(draftBalance ? [draftBalance] : [])]
  const proof = createHash('sha256').update(JSON.stringify(source)).digest('hex')
  return { context, preview: { ...output, proof } }
}
