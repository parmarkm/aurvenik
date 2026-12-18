import { billReferenceKey, type MaterialBill } from './materialBills'
import { materialKey } from './materials'
import type { ProcurementInput, ProcurementRecord } from './procurement'
import { latestSuppliers, procurementStatus } from './procurementStatus'

type Command<A extends ProcurementInput['action']> = Extract<ProcurementInput, { action: A }>
type Rows = readonly ProcurementRecord[]
type Bills = readonly MaterialBill[]

function profileConflict(input: Command<'supplier'>, records: Rows) {
  const current = latestSuppliers(records)
  const supplier = current.find(row => materialKey(row.supplier) === materialKey(input.supplier))
  if (supplier?.operationId !== input.previousId) return 'Supplier details changed. Refresh and review the latest profile.'
  if (input.gstin && current.some(row => row.operationId !== input.previousId && row.gstin === input.gstin)) {
    return 'This GSTIN is already assigned to a different supplier.'
  }
}

function closeConflict(input: Command<'close'>, records: Rows, bills: Bills) {
  const target = records.find(row => row.operationId === input.targetId)
  if (!target) return 'Choose an existing document to close.'
  const status = procurementStatus(target, records, bills)
  if (status !== 'open' && status !== 'partial') return 'Only open or partly received documents can be closed.'
}

function quoteConflict(input: Command<'quote'>, records: Rows, today: string) {
  if (input.date > today) return 'The quotation date cannot be in the future.'
  const duplicate = records.some(row => row.action === 'quote' && materialKey(row.supplier) === materialKey(input.supplier)
    && billReferenceKey(row.reference) === billReferenceKey(input.reference))
  if (duplicate) return 'A quotation with this reference already exists for this supplier.'
}

function checkIndent(input: Command<'quote' | 'order'>, records: Rows, bills: Bills) {
  const indent = records.find(row => row.operationId === input.indentId)
  if (indent?.action !== 'indent' || procurementStatus(indent, records, bills) !== 'open') {
    return 'Choose an open indent. This one is missing, closed or already ordered.'
  }
  const requested = new Map(indent.lines.map(line => [line.code, line.quantity]))
  if (requested.size !== input.lines.length || input.lines.some(line => requested.get(line.code) !== line.quantity)) {
    return 'Match each material and quantity to the selected indent.'
  }
}

function checkQuote(input: Command<'order'>, records: Rows, bills: Bills, today: string) {
  const quote = records.find(row => row.operationId === input.quoteId)
  if (quote?.action !== 'quote' || procurementStatus(quote, records, bills) !== 'open') {
    return 'Choose an open quotation. This one is missing, closed or already ordered.'
  }
  if (quote.validUntil && quote.validUntil < today) return 'This quotation has expired. Request current terms.'
  if (input.indentId !== quote.indentId || materialKey(input.supplier) !== materialKey(quote.supplier)) {
    return 'Use the supplier and indent from the selected quotation.'
  }
  const terms = new Map(quote.lines.map(line => [line.code, line]))
  if (terms.size !== input.lines.length || input.lines.some(line => {
    const match = terms.get(line.code)
    return match?.quantity !== line.quantity || match.amount !== line.amount || match.tax !== line.tax
  })) return 'Match each material, quantity, amount and tax to the selected quotation.'
}

// Re-run these preview checks in the transaction against committed documents.
export function procurementConflict(input: ProcurementInput, records: Rows, bills: Bills, today: string) {
  if (input.action === 'supplier') return profileConflict(input, records)
  if (input.action === 'close') return closeConflict(input, records, bills)
  if (input.action !== 'quote' && input.neededBy && input.neededBy < today) return 'Choose today or later for the required date.'
  if (input.action === 'indent') return
  const supplier = latestSuppliers(records).find(row => materialKey(row.supplier) === materialKey(input.supplier))
  if (!supplier?.active) return 'Choose an active supplier. Register the supplier first if needed.'
  if (input.indentId) {
    const problem = checkIndent(input, records, bills)
    if (problem) return problem
  }
  if (input.action === 'quote') return quoteConflict(input, records, today)
  if (input.quoteId) return checkQuote(input, records, bills, today)
}
