import { initialCredit, reduceCredit } from '../inputCredit'
import type { BillLine, MaterialBill } from '../materialBills'
import { billBalance, type MaterialSettlement } from '../materialSettlement'
import { fromLegacy, type SupplyInvoice } from '../supply'
import type { TaxComponents } from '../tax'
import { jurisdiction } from '../tax/place'
import { allocation, share } from './accrual'
import { posted } from './read'
import { requireFact, type Change } from './schema'
import { facts, fiscalYear } from './source'
import type { PayableBook, Proposal } from './types'

function components(line: BillLine, gstin: string, invoice?: SupplyInvoice, reviewed?: TaxComponents) {
  if (!invoice) return reviewed
  const input = invoice.lines.find(row => row.receiptId === line.receiptId)
  requireFact(input && input.quantity === fromLegacy(line.quantity, line.kind) &&
    input.base - input.discount + input.freight === line.amount, 'Review the matched lot and its invoice value.')
  const { cgst, sgst, igst, cess } = input
  if (!reviewed) {
    const state = gstin.slice(0, 2)
    if (sgst && (!state || jurisdiction(state, state) === 'utgst')) return
    if (Math.abs(cgst - sgst) > 1) return
    return { cgst, sgst, utgst: 0, igst, cess }
  }
  requireFact(cgst === reviewed.cgst && igst === reviewed.igst && cess === reviewed.cess &&
    sgst === reviewed.sgst + reviewed.utgst, 'Review the difference between supplier and GST components.')
  return reviewed
}

function remainingTax(line: BillLine, existing: MaterialSettlement[]) {
  let units = 0, credited = 0
  for (const row of existing) {
    if (row.action !== 'return' || row.receiptId !== line.receiptId) continue
    units += fromLegacy(row.quantity, line.kind)
    credited += row.amount
  }
  const returned = credited - share(line.amount, units, fromLegacy(line.quantity, line.kind))
  requireFact(returned >= 0 && returned <= line.tax, 'Review the historical return allocation.')
  return line.tax - returned
}

function taxPositions(book: PayableBook, bill: MaterialBill, change: Change<'postBill'>, prior: MaterialSettlement[]) {
  const { registration, invoice, check } = facts(book, bill, change)
  const taxes = bill.lines.map((line, i) => {
    const actual = components(line, change.supplierGstin, invoice, check?.document.lines[i].actual)
    const credit = reduceCredit(initialCredit(line.tax, actual), remainingTax(line, prior))
    return { billId: bill.operationId, receiptId: line.receiptId, credit }
  })
  return { taxes, registration }
}

export function postBill(book: PayableBook, bill: MaterialBill, change: Change<'postBill'>): Proposal {
  const { supplier, invoiceNumber, invoiceDate, operationId } = bill
  requireFact(!posted(book, operationId), 'This invoice has already been posted.')
  const prior = book.settlements.filter(row => row.billId === operationId)
  requireFact(!prior.some(row => row.date > change.date), 'Choose a posting date covering all prior settlements.')
  const { taxes, registration } = taxPositions(book, bill, change, prior)
  const pending = taxes.reduce((sum, row) => sum + row.credit.pending, 0)
  const cleared = bill.matched ? bill.lines.flatMap(line => allocation(book, line, change.date)) : []
  const unbilled = cleared.reduce((sum, row) => sum + row.amount, 0)
  const { credited, paid } = billBalance(bill, prior)
  const net = bill.total - credited
  requireFact(net >= pending, 'Resolve credits exceeding net material value before recognizing this bill.')
  const summary = 'Record the invoice and pending input tax. Include ' + prior.length + ' prior settlements without moving stock.'
  return {
    supplier, invoiceNumber, registration, taxes, cleared, summary, fiscalYear: fiscalYear(invoiceDate),
    sourceIds: [operationId, ...prior.map(row => row.operationId)],
    movements: [{ payable: paid - net, bank: -paid, pending, unbilled, inventory: -unbilled },
      { [change.destination]: net - pending }],
  }
}
