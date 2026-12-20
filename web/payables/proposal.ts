import { payableRows, payableSchema, previewPayable, type PayableBook, type PayableInput } from '../../shared/payables'
import { parseQuantity, toLegacy } from '../../shared/supply'
import { taxUnits } from '../../shared/tax'
import { newId } from '../operation'
import { readMapping } from './Mapping'
import type { Action } from './navigation'

const text = (f: FormData, name: string) => String(f.get(name) ?? '').trim()

function money(f: FormData) {
  const amount = taxUnits(text(f, 'amount'))
  if (!amount) throw new RangeError('Enter a positive amount in rupees with up to two decimal places.')
  return amount
}

function purchaseCheck(data: FormData) {
  const checkId = text(data, 'checkId')
  return checkId ? { checkId } : {}
}

function postBill(data: FormData) {
  return {
    siteId: text(data, 'siteId'), due: text(data, 'due'), supplierGstin: text(data, 'supplierGstin'),
    destination: text(data, 'destination'), evidence: text(data, 'evidence'), ...purchaseCheck(data),
  }
}

function credit(data: FormData, book: PayableBook, billId: string, receiptId: string) {
  const use = text(data, 'use')
  const row = payableRows(book).find(item => item.bill.operationId === billId)
  const tax = row?.taxes.find(line => line.receiptId === receiptId)?.credit.tax
  if (!tax) throw new RangeError('Choose a current line with input tax.')
  const eligible = use === 'shared' ? money(data) : use === 'eligible' ? tax : 0
  if (eligible > tax) throw new RangeError('Check the eligible amount against remaining input tax.')
  return {
    use, eligible, statement: text(data, 'statement'), ims: text(data, 'ims'),
    reviewer: text(data, 'reviewer'), due: text(data, 'due'), ...purchaseCheck(data),
  }
}

function quantity(book: PayableBook, f: FormData, bill: string, receipt: string) {
  const item = book.bills.find(row => row.operationId === bill)?.lines.find(line => line.receiptId === receipt)
  const value = item && parseQuantity(text(f, 'quantity'), item.kind)
  if (!value) throw new RangeError('Enter a positive weight in mg, g or kg, or a whole packaging count.')
  return toLegacy(value, item.kind)
}

function fields(book: PayableBook, action: Action, f: FormData) {
  const reference = text(f, 'reference')
  const billId = text(f, 'billId'), receiptId = text(f, 'receiptId')
  const destination = text(f, 'destination')
  switch (action) {
    case 'setup': return { mapping: readMapping(f) }
    case 'accrue': return { receiptId, amount: money(f) }
    case 'postBill': return { billId, ...postBill(f) }
    case 'advance': return { supplier: text(f, 'supplier'), reference, amount: money(f) }
    case 'applyAdvance': return { billId, advanceId: text(f, 'advanceId'), reference, amount: money(f) }
    case 'payment': return { billId, reference, amount: money(f) }
    case 'credit':
    case 'debit': return { billId, reference, destination, amount: money(f) }
    case 'return': return { billId, receiptId, destination, reference, quantity: quantity(book, f, billId, receiptId) }
    default: return {
      billId, receiptId, destination, evidence: text(f, 'evidence'),
      ...(action === 'reviewITC' ? credit(f, book, billId, receiptId) : { amount: money(f) }),
    }
  }
}

function validate(book: PayableBook, change: unknown): PayableInput {
  const parsed = payableSchema.safeParse({
    companyId: book.books.company?.id, revision: book.revision, token: book.token, operationId: newId(), change,
  })
  if (parsed.success) return parsed.data
  const fault = parsed.error.issues[0]
  const field = String(fault.path.at(-1)).replace(/([A-Z])/g, ' $1').toLowerCase()
  if (field === 'supplier gstin') throw new RangeError('Check the supplier GSTIN. Use the complete 15 characters.')
  throw new RangeError('Check ' + field + '. ' + fault.message)
}

export function proposal(book: PayableBook, action: Action, form: FormData) {
  const change = { action, date: text(form, 'date'), reason: text(form, 'reason'), ...fields(book, action, form) }
  const input = validate(book, change)
  return { input, effect: previewPayable(book, input) }
}

export type Proposal = ReturnType<typeof proposal>
