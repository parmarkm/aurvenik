import { changeCredit, initialCredit, reduceCredit, type CreditChange, type CreditState } from '../inputCredit'
import type { MaterialBill } from '../materialBills'
import { returnParts } from '../materialSettlement'
import { facts } from './source'
import { checkCost } from './settle'
import { lineTaxes, posted } from './read'
import { requireFact, type Change } from './schema'
import type { Movement, PayableBook, Proposal, TaxPosition } from './types'

function position(book: PayableBook, billId: string, receiptId: string) {
  const row = lineTaxes(book, billId).find(item => item.receiptId === receiptId)
  requireFact(row, 'Choose a posted invoice line to review.')
  return row
}

function differences(before: CreditState, after: CreditState, destination: string): Movement {
  return {
    eligible: after.eligible - before.eligible, claimed: after.claimed - before.claimed,
    reversed: after.reversed - before.reversed, pending: after.pending - before.pending,
    [destination]: after.blocked - before.blocked,
  }
}

function supportedLine(book: PayableBook, row: TaxPosition, checkId: string) {
  const { billId, receiptId, credit } = row
  requireFact(!credit.components, 'An existing component record cannot be replaced.')
  const post = posted(book, billId)
  const bill = book.bills.find(item => item.operationId === billId)
  requireFact(bill && post?.change.action === 'postBill', 'Check the original invoice posting.')
  const { registration, check } = facts(book, bill, { ...post.change, checkId })
  requireFact(check && registration.id === post.effect.registration?.id, 'Review the original registration.')
  const i = bill.lines.findIndex(line => line.receiptId === receiptId)
  const actual = check.document.lines[i]?.actual
  requireFact(actual, 'Select a purchase assessment with actual components.')
  // Restore the original split, then account for any historical returns. The
  // caller posts only the difference from the last recorded decision.
  return reduceCredit(initialCredit(bill.lines[i].tax, actual), credit.tax)
}

function assess(book: PayableBook, row: TaxPosition, input: CreditChange & { checkId?: string }) {
  const { checkId, ...change } = input
  const state = checkId ? supportedLine(book, row, checkId) : row.credit
  return changeCredit(state, change)
}

export function reviewCredit(book: PayableBook, input: Change<CreditChange['action']>): Proposal {
  const { billId, receiptId, date, destination, ...change } = input
  const row = position(book, billId, receiptId)
  const post = posted(book, billId)
  if (change.action === 'reviewITC' && change.eligible) {
    requireFact(post?.effect.registration?.status === 'registered' &&
      post.change.action === 'postBill' && post.change.supplierGstin,
    'Recovery requires verified supplier and recipient registration details.')
  }
  const credit = assess(book, row, change)
  const summary = 'Record the line evidence and credit balances on ' + date + '. No filing or supplier payment.'
  return { summary, taxes: [{ ...row, credit }], movements: [differences(row.credit, credit, destination)] }
}

export function returnGoods(
  book: PayableBook, bill: MaterialBill, change: Change<'return'>, operationId: string,
): Proposal {
  const { destination, billId, receiptId, quantity, date, reason, reference } = change
  const line = bill.lines.find(row => row.receiptId === receiptId)
  requireFact(line, 'Select a lot on this invoice.')
  const row = position(book, billId, receiptId)
  requireFact(quantity <= (book.returnable[receiptId] ?? 0), 'The requested return exceeds available unheld stock.')
  const { net, tax } = returnParts(line, quantity, book.settlements, bill)
  checkCost(book, bill, net)
  const amount = net + tax
  const credit = reduceCredit(row.credit, row.credit.tax - tax)
  return {
    summary: 'Remove returned units from this lot and reduce the supplier balance and related input tax.',
    taxes: [{ ...row, credit }],
    settlement: { action: 'return', operationId, billId, receiptId, quantity, date, reason, reference, amount },
    movements: [{ payable: amount, [destination]: -net }, differences(row.credit, credit, destination)],
  }
}
