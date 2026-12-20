import { parseQuantity, reviewMatch, supplySchema } from '../../../shared/supply'
import type { MatchLine, SupplyChange, SupplyInvoice } from '../../../shared/supply'
import { deliveries, material, openIssues, type Context, type Item } from './choices'

function value(data: FormData, key: string, index = 0) {
  return String(data.getAll(key)[index] ?? '').trim()
}

function amount(data: FormData, key: string, index = 0) {
  const raw = value(data, key, index)
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(raw)
  if (!match) throw new Error('Enter a non-negative number with at most two decimal places for amounts and percentages.')
  const result = Number(match[1] + (match[2] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(result)) throw new Error('Enter a smaller value.')
  return result
}

function quantity(data: FormData, key: string, item: Item, index = 0) {
  const count = parseQuantity(value(data, key, index), item.kind)
  if (count === undefined) throw new Error(item.kind === 'ingredient'
    ? 'Use grams, kg or mg with no fractions of a milligram.' : 'Enter a whole number of packaging units.')
  return count
}

function specification({ book }: Context, data: FormData): SupplyChange {
  const code = value(data, 'code')
  const item = material(book, code)
  return {
    action: 'spec', code, effective: value(data, 'effective'), grade: value(data, 'grade'), condition: value(data, 'condition'),
    recoveryBps: amount(data, 'recoveryBps'), allowanceBps: amount(data, 'allowanceBps'),
    pack: quantity(data, 'pack', item), reserve: quantity(data, 'reserve', item),
    packPrice: value(data, 'packPrice') ? amount(data, 'packPrice') : undefined,
    taxBps: value(data, 'taxBps') ? amount(data, 'taxBps') : undefined,
    substitute: value(data, 'substitute') || undefined, allergens: value(data, 'allergens') || undefined,
    hsn: value(data, 'hsn') || undefined,
  }
}

function delivery({ book }: Context, data: FormData): SupplyChange {
  const code = value(data, 'code')
  const item = material(book, code)
  const damaged = quantity(data, 'damaged', item)
  const reason = value(data, 'reason') || undefined
  if (damaged && !reason) throw new Error('Explain the damaged or rejected quantity.')
  return {
    action: 'delivery', code, supplier: value(data, 'supplier'), orderId: value(data, 'orderId') || undefined,
    reference: value(data, 'reference'), date: value(data, 'date'), lot: value(data, 'lot'),
    expiry: value(data, 'expiry') || undefined, accepted: quantity(data, 'accepted', item), damaged, reason,
  }
}

function issue(context: Context, data: FormData): SupplyChange {
  const receiptId = value(data, 'receiptId')
  const lot = deliveries(context, 'issue').find(row => row.value === receiptId)
  if (!lot) throw new Error('Choose an available lot at this site.')
  const count = quantity(data, 'quantity', lot.item)
  if (count > lot.quantity) throw new Error('The issue exceeds available stock in this lot.')
  return { action: 'issue', ...(context.intent.runId && { runId: context.intent.runId }), receiptId, quantity: count, trial: value(data, 'trial'), reason: value(data, 'reason') }
}

function reconcile(context: Context, data: FormData): SupplyChange {
  const issueId = value(data, 'issueId')
  const row = openIssues(context).find(entry => entry.value === issueId)
  if (!row) throw new Error('Choose an open issue at this site.')
  const returned = quantity(data, 'returned', row.item)
  const discarded = quantity(data, 'discarded', row.item)
  if (returned + discarded > row.issue.quantity) throw new Error('Returns and discard cannot exceed the issued quantity.')
  return {
    action: 'reconcile', issueId, returned, discarded, reason: value(data, 'reason'),
    safe: data.has('safe'), cancelled: data.has('cancelled'),
  }
}

function invoice(context: Context, data: FormData): SupplyInvoice {
  const options = deliveries(context, 'invoice')
  const lines = data.getAll('receiptId').map((id, index): MatchLine => {
    const row = options.find(option => option.value === id)
    if (!row) throw new Error('Choose an unbilled delivery at this site.')
    return {
      receiptId: row.value, quantity: quantity(data, 'quantity', row.item, index),
      base: amount(data, 'base', index), discount: amount(data, 'discount', index), freight: amount(data, 'freight', index),
      cgst: amount(data, 'cgst', index), sgst: amount(data, 'sgst', index),
      igst: amount(data, 'igst', index), cess: amount(data, 'cess', index),
    }
  })
  return {
    action: 'invoice', invoiceNumber: value(data, 'invoiceNumber'), invoiceDate: value(data, 'invoiceDate'),
    supplier: value(data, 'supplier'), gstin: value(data, 'gstin').toUpperCase() || undefined,
    reason: value(data, 'reason') || undefined, lines,
  }
}

const readers = { delivery, issue, reconcile, invoice, spec: specification }

export function readChange(context: Context, data: FormData) {
  const action = context.intent.action
  if (action === 'file' || action === 'stock' || action === 'pick') throw new Error('Select a stock operation.')
  const parsed = supplySchema.shape.change.safeParse(readers[action](context, data))
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new Error([first.path.join(' '), first.message].filter(Boolean).join(' · '))
  }
  const change = parsed.data
  if (change.action === 'invoice') {
    const { differences } = reviewMatch(context.book, context.siteId, change)
    if (differences.length && !change.reason) throw new Error([...differences, 'Enter a reason for the difference.'].join(' '))
  }
  return change
}
