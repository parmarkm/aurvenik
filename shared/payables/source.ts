import { type MaterialBill, billReferenceKey } from '../materialBills'
import { materialKey } from '../materials'
import { latestSuppliers } from '../procurement'
import { registrationOn } from '../registration'
import type { TaxRecord } from '../tax'
import type { PayableBook } from './types'
import { requireFact, type Change } from './schema'

type Post = Change<'postBill'>
type Invoice = Pick<MaterialBill, 'supplier' | 'invoiceNumber' | 'invoiceDate'>

export function fiscalYear(date: string) {
  return Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 4 ? 1 : 0)
}

function duplicate(book: PayableBook, bill: Invoice, change: Post) {
  return book.entries.some(({ change: row, effect }) => {
    if (row.action !== 'postBill' || row.billId === change.billId) return false
    const same = change.supplierGstin && row.supplierGstin ? row.supplierGstin === change.supplierGstin
      : materialKey(effect.supplier ?? '') === materialKey(bill.supplier)
    return same && effect.fiscalYear === fiscalYear(bill.invoiceDate) &&
      billReferenceKey(effect.invoiceNumber ?? '') === billReferenceKey(bill.invoiceNumber)
  })
}

function supplier(book: PayableBook, bill: MaterialBill, change: Post) {
  const profile = latestSuppliers(book.suppliers).find(s => materialKey(s.supplier) === materialKey(bill.supplier))
  const source = book.supply.find(s => s.operationId === bill.operationId)?.change
  const invoice = source?.action === 'invoice' ? source : undefined
  requireFact(!bill.matched || invoice, 'Check the missing site invoice before posting.')
  const expected = invoice?.gstin || profile?.gstin
  requireFact(!expected || change.supplierGstin === expected, 'Check the supplier GSTIN against the saved invoice or supplier.')
  requireFact(!duplicate(book, bill, change), 'This supplier invoice number and financial year are already posted.')
  return invoice
}

function sameDocument({ document }: TaxRecord, bill: MaterialBill, siteId: string) {
  return document.flow === 'purchase' && document.siteId === siteId && document.date === bill.invoiceDate &&
    billReferenceKey(document.reference) === billReferenceKey(bill.invoiceNumber) &&
    materialKey(document.counterparty) === materialKey(bill.supplier)
}

function verifyCheck(check: TaxRecord, bill: MaterialBill, change: Post) {
  const { document, result } = check
  requireFact(sameDocument(check, bill, change.siteId) && result.lines.length === bill.lines.length &&
    (!change.supplierGstin || document.supplierState === change.supplierGstin.slice(0, 2)),
  'Choose the purchase assessment for this supplier, invoice, date and site.')
  requireFact(result.totals?.payable === bill.total, 'Review the GST assessment total and invoice rounding.')
  for (const [index, line] of bill.lines.entries()) {
    const { actual, item } = document.lines[index]
    requireFact(item === line.code && result.lines[index].base === line.amount && actual &&
      Object.values(actual).reduce((n, value) => n + value, 0) === line.tax,
    'GST assessment differs from invoice line ' + (index + 1) + '. Review the material and actual amounts.')
  }
}

export function facts(book: PayableBook, bill: MaterialBill, change: Post) {
  const { siteId, checkId } = change
  const site = book.sites.find(row => row.id === siteId && row.companyId === book.books.company?.id)
  requireFact(site && (!bill.siteId || bill.siteId === siteId), 'Select the original invoice site.')
  requireFact(change.date >= bill.invoiceDate && change.due >= bill.invoiceDate, 'Check posting and due dates against the invoice.')
  const registration = registrationOn(book.registrations, siteId, bill.invoiceDate)
  requireFact(registration, 'Record the site registration status covering the invoice date.')
  const invoice = supplier(book, bill, change)
  const reverseCharge = book.checks.some(row => sameDocument(row, bill, siteId) &&
    row.result.lines.some(line => line.recipient > 0))
  requireFact(!reverseCharge, 'Reverse charge needs a separate recipient liability review. Leave this invoice unposted.')
  const check = book.checks.find(row => row.id === checkId)
  requireFact(!checkId || check, 'Review the saved GST check.')
  if (check) {
    requireFact(check.result.registration.id === registration.id, 'Review the GST registration used for this check.')
    verifyCheck(check, bill, change)
  }
  return { registration, invoice, check }
}
