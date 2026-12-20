import { type MaterialBill, billReferenceKey } from '../materialBills'
import { billBalance } from '../materialSettlement'
import { materialKey } from '../materials'
import { latestSuppliers } from '../procurement'
import { advances, lineTaxes, posted } from './read'
import { requireFact, type Change } from './schema'
import type { PayableBook, Proposal } from './types'

type Settle = Change<'payment' | 'applyAdvance' | 'debit' | 'credit'>

export function checkReference(book: PayableBook, supplier: string, reference: string) {
  const matches = (name: string, ref: string) => materialKey(name) === materialKey(supplier) &&
    billReferenceKey(reference) === billReferenceKey(ref)
  const duplicate = book.settlements.some(row => matches(row.supplier, row.reference)) ||
    advances(book).some(row => matches(row.supplier, row.reference))
  requireFact(!duplicate, 'That supplier reference is already recorded. Review the statement.')
}

export function advance(book: PayableBook, change: Change<'advance'>): Proposal {
  const { supplier, reference, amount } = change
  const profile = latestSuppliers(book.suppliers).find(row => materialKey(row.supplier) === materialKey(supplier))
  requireFact(profile?.active, 'Select an active supplier from Purchasing.')
  checkReference(book, supplier, reference)
  return {
    supplier: profile.supplier, summary: 'Record prepayment against this supplier. No stock or tax change.',
    sourceIds: [profile.operationId], movements: [{ advance: amount, bank: -amount }],
  }
}

function checkAdvance(book: PayableBook, supplier: string, change: Change<'applyAdvance'>) {
  const row = advances(book).find(item => item.advanceId === change.advanceId)
  requireFact(row && materialKey(row.supplier) === materialKey(supplier), 'Use an advance from the same supplier.')
  const profileId = book.entries.find(e => e.operationId === row.advanceId)?.effect.sourceIds?.[0]
  const profile = book.suppliers.find(entry => entry.operationId === profileId)
  const invoice = posted(book, change.billId)?.change
  requireFact(profile?.action === 'supplier' && invoice?.action === 'postBill' &&
    (!profile.gstin || !invoice.supplierGstin || profile.gstin === invoice.supplierGstin),
  'Check the supplier GSTIN on the advance and the posted invoice.')
  requireFact(row.date <= change.date && row.remaining >= change.amount, 'Check the advance date and unused amount.')
}

export function checkCost(book: PayableBook, bill: MaterialBill, reduction: number) {
  const balance = billBalance(bill, book.settlements)
  const tax = lineTaxes(book, bill.operationId).reduce((n, row) => n + row.credit.tax, 0)
  requireFact(bill.total - balance.credited - tax >= reduction, 'The credit exceeds remaining net value. Review earlier notes.')
}

export function settlement(book: PayableBook, bill: MaterialBill, change: Settle, operationId: string): Proposal {
  const { billId, amount, date, reference, reason, action } = change
  const row = { operationId, billId, date, amount, reference, reason }
  if (action === 'payment' || action === 'applyAdvance') {
    const applying = action === 'applyAdvance'
    if (applying) checkAdvance(book, bill.supplier, change)
    requireFact(amount <= billBalance(bill, book.settlements).due, 'Payment exceeds the outstanding invoice balance.')
    return {
      summary: applying ? 'Apply an existing advance. No new bank payment.' : 'Record payment against this invoice.',
      settlement: { ...row, action: 'payment' },
      movements: [{ payable: amount, [applying ? 'advance' : 'bank']: -amount }],
    }
  }
  const debit = change.action === 'debit'
  if (!debit) checkCost(book, bill, amount)
  const cost = debit ? amount : -amount
  return {
    summary: 'Record a price-only ' + action + ' note. No GST or quantity change.',
    settlement: { ...row, action: 'credit', ...(debit && { debit: true }) },
    movements: [{ payable: -cost, [change.destination]: cost }],
  }
}
