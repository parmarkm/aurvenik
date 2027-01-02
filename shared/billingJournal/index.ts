import { validateChange, type Books } from '../books'
import { posting, type Line } from '../books/posting'
import type { AdvanceDraft } from '../advances'
import type { Totals } from '../tax'
import { receiptTender, type TenderAllocation } from '../tender'
import { missingAccounts, readMapping, type Mapping, type Role } from './accounts'

export { advanceAccount, clearingAccounts, labels, mappingSchema, missingAccounts, roleCategory, suggestedCodes, type Mapping, type Role } from './accounts'

type Document = {
  date: string
  number: string
  kind: 'invoice' | 'supply' | 'credit' | 'debit'
  settlement: 'cash' | 'credit'
  totals: Totals
  tender?: TenderAllocation
  advance?: number
}

const narrations = { invoice: 'Tax invoice', supply: 'Bill of supply', credit: 'Credit note', debit: 'Debit note' }
const components = ['cgst', 'sgst', 'utgst', 'igst', 'cess'] as const

// The GST owner calculates the amounts. Billing accepts only forward charges
// and keeps all approved paise without a separate rounding or suspense entry.
function checkAmounts({ kind, totals }: Document) {
  const { base, tax, payable, supplier, rounding, recipient } = totals
  if (rounding !== 0 || recipient !== 0 || supplier !== payable) {
    throw new RangeError('Review rounding, reverse charge and the approved payable before posting.')
  }
  const amounts = [base, payable, ...components.map(part => tax[part])]
  if (payable <= 0 || amounts.some(amount => !Number.isSafeInteger(amount) || amount < 0)) {
    throw new RangeError('Enter a positive total and use non-negative integer paise.')
  }
  if (kind === 'supply' && components.some(part => tax[part])) throw new RangeError('Review tax on the bill of supply.')
}

// Notes change balances only. Actual cash refunds are a separate payment event.
function counterAccount({ kind, settlement }: Document): Role {
  if (settlement === 'credit') return 'receivable'
  if (kind === 'debit') throw new RangeError('Only a sale on credit can receive a debit note.')
  return kind === 'credit' ? 'refunds' : 'cash'
}

function settlementLines(codes: Mapping, doc: Document, payable: number): Line[] {
  if (payable === 0) return []
  if (!doc.tender || doc.settlement === 'credit' || doc.kind === 'credit') {
    return [{ code: codes[counterAccount(doc)], side: doc.kind === 'credit' ? 'credit' : 'debit', paise: payable }]
  }
  if (doc.kind === 'debit') throw new RangeError('Review the recorded payment amounts.')
  return tenderLines(codes, { total: payable, tender: doc.tender }, 'debit')
}

type Payment = { total: number; tender: TenderAllocation }

function tenderLines(codes: Mapping, payment: Payment, side: Line['side']): Line[] {
  const paid = receiptTender(payment)
  if (!paid) throw new RangeError('Review the recorded payment amounts.')
  return (['cash', 'upi', 'card'] as const).flatMap(method => {
    if (!paid[method]) return []
    const code = codes[method]
    if (!code) throw new RangeError('Set up the ' + (method === 'upi' ? 'UPI' : 'card') + ' clearing account in Billing terms.')
    return [{ code, side, paise: paid[method] }]
  })
}

function advanceLine(codes: Mapping, amount: number, side: Line['side']): Line {
  if (!codes.advance) throw new RangeError('Set up the customer advances liability in Billing terms.')
  return { code: codes.advance, side, paise: amount }
}

function appliedAdvance(codes: Mapping, doc: Document) {
  const amount = doc.advance ?? 0
  if (!Number.isSafeInteger(amount) || amount < 0 || amount > doc.totals.payable ||
      (amount && doc.kind !== 'invoice' && doc.kind !== 'supply')) {
    throw new RangeError('Review the advance against the invoice total.')
  }
  return {
    remaining: doc.totals.payable - amount,
    lines: amount ? [advanceLine(codes, amount, 'debit')] : [],
  }
}

function linesFor(codes: Mapping, doc: Document): Line[] {
  const { base, tax } = doc.totals
  const amounts = [['revenue', base] as const, ...components.map(part => [part, tax[part]] as const)]
  const credit = doc.kind === 'credit'
  const prior = appliedAdvance(codes, doc)
  return [
    ...prior.lines,
    ...settlementLines(codes, doc, prior.remaining),
    ...amounts.filter(([, paise]) => paise).map(([role, paise]): Line => ({
      code: codes[role], side: credit ? 'debit' : 'credit', paise,
    })),
  ]
}

export function journal(books: Books, mapping: Mapping, doc: Document) {
  const codes = readMapping(mapping)
  if (missingAccounts(books, codes).length) throw new RangeError('Confirm billing accounts before posting.')
  checkAmounts(doc)
  const narration = narrations[doc.kind] + ' ' + doc.number
  return checkedJournal(books, doc.date, narration, linesFor(codes, doc))
}

function checkedJournal(books: Books, date: string, narration: string, lines: Line[]) {
  const proposed = posting.safeParse({ kind: 'journal', date, narration, lines })
  if (!proposed.success) throw new RangeError(proposed.error.issues[0].message)
  const error = validateChange(books.entries, proposed.data)
  if (error) throw new RangeError(error)
  return { ...proposed.data, kind: 'journal' as const }
}

// Match the immutable source without requiring its historical period to stay open.
export function hasBillingJournal(books: Books, mapping: Mapping, doc: Document, id: string, revision?: number) {
  const posted = books.entries.find(row => row.revision === revision && row.id === id)?.change
  if (posted?.kind !== 'journal' || !('source' in posted) || posted.source !== 'billing' || posted.date !== doc.date) return false
  if (books.entries.some(row => row.change.kind === 'reverse' && row.change.original === revision)) return false
  checkAmounts(doc)
  const expected = linesFor(readMapping(mapping), doc)
  return posted.narration === narrations[doc.kind] + ' ' + doc.number && posted.lines.length === expected.length &&
    posted.lines.every(({ code, side, paise }, i) => code === expected[i].code && side === expected[i].side && paise === expected[i].paise)
}

// Credits already reversed revenue and tax. Pay only the resulting liability.
export function retailRefundJournal(books: Books, mapping: Mapping, date: string, receipt: number, payment: Payment) {
  const codes = readMapping(mapping)
  if (missingAccounts(books, codes).length) throw new RangeError('Confirm billing accounts before posting.')
  return checkedJournal(books, date, 'Sale refund · Receipt ' + receipt, [
    { code: codes.refunds, side: 'debit', paise: payment.total }, ...tenderLines(codes, payment, 'credit'),
  ])
}

export function advanceJournal(books: Books, mapping: Mapping, date: string, revision: number, { amount, method }: AdvanceDraft) {
  return customerAdvanceJournal(books, mapping, date, revision, { amount, method }, 'receipt')
}

export function refundAdvanceJournal(books: Books, mapping: Mapping, date: string, revision: number, payment: Pick<AdvanceDraft, 'amount' | 'method'>) {
  return customerAdvanceJournal(books, mapping, date, revision, payment, 'refund')
}

function customerAdvanceJournal(books: Books, mapping: Mapping, date: string, revision: number,
  { amount, method }: Pick<AdvanceDraft, 'amount' | 'method'>, movement: 'receipt' | 'refund',
) {
  const codes = readMapping(mapping)
  if (missingAccounts(books, codes).length) throw new RangeError('Confirm billing accounts before posting.')
  const code = codes[method]
  if (!code) throw new RangeError('Set up the ' + (method === 'upi' ? 'UPI' : method) + ' clearing account in Billing terms.')
  const refund = movement === 'refund'
  const narration = (refund ? 'Advance refund' : 'Customer advance') + ' · Pre-order B' + revision
  return checkedJournal(books, date, narration, [
    { code, side: refund ? 'credit' : 'debit', paise: amount }, advanceLine(codes, amount, refund ? 'debit' : 'credit'),
  ])
}
