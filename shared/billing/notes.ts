import { documentTotals, lineAmounts, taxSum } from '../../modules/tax/index'
import type { AssessedLine, TaxComponents } from '../tax'
import { billingRows } from './rows'
import { check, type BillChange } from './schema'
import { nextNumber } from './series'
import type { BillDocument, BillEntry, BillingContext } from './types'

type Note = Extract<BillChange, { kind: 'credit' | 'debit' }>

function source(entries: BillEntry[], change: Note) {
  const original = entries.find(row => row.id === change.original)?.document
  check(original && !original.original, 'Choose a tax invoice or bill of supply for the adjustment.')
  check(change.kind === 'credit' || (original.order.buyer && original.order.settlement === 'credit'),
    'Only issue a debit note against a named credit sale.')
  check(original.result.lines[change.line - 1], 'Choose a line of the original sale.')
  return original
}

function priorAmount(entries: BillEntry[], { kind, original, line }: Note) {
  let amount = 0
  for (const { change } of entries) {
    if (change.kind === kind && change.original === original && change.line === line) amount += change.amount
  }
  return amount
}

// Allocate credits from the exact invoiced components. Calculate cumulative
// amounts before subtraction so splitting a credit cannot gain or lose paise.
function credit(line: AssessedLine, amount: number): TaxComponents {
  check(amount <= line.base, 'Cumulative credits exceed the original line value before tax.')
  const part = (key: keyof TaxComponents) => {
    const share = BigInt(line.tax[key]) * BigInt(amount)
    return Number((share + BigInt(line.base) / 2n) / BigInt(line.base))
  }
  return { cgst: part('cgst'), sgst: part('sgst'), utgst: part('utgst'), igst: part('igst'), cess: part('cess') }
}

function debit(line: AssessedLine, amount: number) {
  if (!amount) return { cgst: 0, sgst: 0, utgst: 0, igst: 0, cess: 0 }
  const { gstBps, cessBps } = line.rule.rule
  return lineAmounts({ amount, discount: 0, inclusive: false, reverse: false, gstBps, cessBps, levy: line.levy }).tax
}

function adjustment(entries: BillEntry[], change: Note, line: AssessedLine): AssessedLine {
  const prior = priorAmount(entries, change)
  const calculate = change.kind === 'credit' ? credit : debit
  const before = calculate(line, prior)
  const after = calculate(line, prior + change.amount)
  const delta = (key: keyof TaxComponents) => after[key] - before[key]
  const tax = { cgst: delta('cgst'), sgst: delta('sgst'), utgst: delta('utgst'), igst: delta('igst'), cess: delta('cess') }
  return { ...line, base: change.amount, tax, supplier: change.amount + taxSum(tax), recipient: 0 }
}

export function note({ today: date, entries }: BillingContext, change: Note): BillDocument {
  const { kind, reason, line: sourceLine, amount } = change
  const original = source(entries, change)
  check(original.date <= date, 'Choose an adjustment date on or after the original issue.')
  const index = sourceLine - 1
  const corrected = adjustment(entries, change, original.result.lines[index])
  const totals = documentTotals([corrected], false)
  if (kind === 'credit' && original.advance && original.order.settlement === 'credit') {
    const due = billingRows(entries).find(row => row.id === change.original)?.outstanding ?? 0
    check(totals.payable <= due, 'This credit exceeds the remaining receivable. Review the refund separately.')
  }
  if (kind === 'debit') {
    const due = billingRows(entries).find(row => row.id === change.original)?.outstanding
    check(due !== undefined && Number.isSafeInteger(due + totals.payable), 'The receivable exceeds the supported range.')
  }
  const number = nextNumber(entries, original.result.registration.gstin, kind, date)
  const line = { ...original.facts.lines[index], amount, discount: 0, inclusive: false }
  const facts = { ...original.facts, date, reference: number, lines: [line] }
  const order = { ...original.order, lines: [original.order.lines[index]] }
  const result = { ...original.result, lines: [corrected], totals }
  return {
    ...original, ...(original.tender && { tender: undefined }), ...(original.advance && { advance: undefined }), number, date, kind, reason, sourceLine, original: original.number, originalDate: original.date,
    due: kind === 'credit' ? date : original.due, order, facts, result, totals,
  }
}
