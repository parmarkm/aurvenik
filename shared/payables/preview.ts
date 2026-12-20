import { journal, missingAccounts } from '../payableJournal'
import { accrue } from './accrual'
import { returnGoods, reviewCredit } from './credit'
import { postBill } from './purchase'
import { accountMapping, posted } from './read'
import { PayableError, payableSchema, requireFact, type PayableInput } from './schema'
import { advance, checkReference, settlement } from './settle'
import type { PayableBook, PayableEffect, Proposal } from './types'

function propose(book: PayableBook, { change, operationId }: PayableInput): Proposal {
  if (change.action === 'advance') return advance(book, change)
  if (change.action === 'accrue') return accrue(book, change)
  requireFact('billId' in change, 'Choose a supplier invoice.')
  const bill = book.bills.find(row => row.operationId === change.billId)
  requireFact(bill, 'Choose an existing invoice.')
  if (change.action === 'postBill') return postBill(book, bill, change)
  requireFact(posted(book, change.billId), 'Post this invoice in Payables first.')
  const prior = book.entries.findLast(row => 'billId' in row.change && row.change.billId === change.billId)
  requireFact(prior && prior.change.date <= change.date, 'Choose a date on or after the last entry for this invoice.')
  const details = { supplier: bill.supplier, invoiceNumber: bill.invoiceNumber, sourceIds: [bill.operationId] }
  if (!('reference' in change)) return { ...details, ...reviewCredit(book, change) }
  checkReference(book, bill.supplier, change.reference)
  const result = change.action === 'return' ? returnGoods(book, bill, change, operationId)
    : settlement(book, bill, change, operationId)
  return { ...details, ...result }
}

function validated(book: PayableBook, request: PayableInput) {
  const parsed = payableSchema.safeParse(request)
  requireFact(parsed.success, 'Check payable fields, amounts and evidence.')
  const input = parsed.data
  if (!book.books.company || book.books.company.id !== input.companyId || book.revision !== input.revision ||
      book.token !== input.token || book.entries.some(row => row.operationId === input.operationId)) {
    throw new PayableError('Refresh Payables and review the current records.', 409)
  }
  requireFact(input.change.date <= book.today, 'The accounting date cannot be in the future.')
  return input
}

export function previewPayable(book: PayableBook, request: PayableInput): PayableEffect {
  const input = validated(book, request)
  const { change } = input
  const mapping = accountMapping(book)
  if (change.action === 'setup') {
    requireFact(!mapping, 'Payable accounts are already set up.')
    const accounts = missingAccounts(book.books, change.mapping)
    return { summary: 'Confirm payable account mapping and add missing accounts to Books.', accounts }
  }
  requireFact(mapping, 'Set up payable accounts first.')
  const { movements, ...result } = propose(book, input)
  const posting = journal(book.books, mapping, change.date, 'Supplier accounting · ' + change.action, movements)
  return posting ? { ...result, journal: posting } : result
}
