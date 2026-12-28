import { assess, type AssessedLine } from '../tax'
import { saleFacts } from './orders'
import { check, type BillOrder, type Terms } from './schema'
import { dueDate, nextCounterNumber, nextNumber } from './series'
import type { BillDocument, BillingContext } from './types'

function classification(lines: AssessedLine[]) {
  const kinds = new Set(lines.map(line => {
    const { treatment, reverse } = line.rule.rule
    check(!reverse && treatment !== 'non-gst', 'Refer reverse charge and non-GST supplies for a separate review.')
    check(line.base > 0, 'Review line values and discounts before issue.')
    return treatment === 'taxable' ? 'invoice' : 'supply'
  }))
  check(kinds.size === 1, 'Separate taxable lines from exempt or nil-rated supplies.')
  return kinds.has('invoice') ? 'invoice' : 'supply'
}

export function issue(ctx: BillingContext, order: BillOrder, terms: Terms): BillDocument {
  const { today: date, tax, entries, info } = ctx
  check(tax.company, 'Open the issuing company first.')
  const facts = saleFacts(ctx, order)
  const result = assess(tax, facts)
  const { totals, registration } = result
  check(totals && totals.payable > 0, 'Review the payable amount.')
  check(!order.receipt || totals.payable === ctx.receipt?.total, 'The billed amount must match the paid receipt.')
  const kind = classification(result.lines)
  const number = ctx.counterSeries
    ? nextCounterNumber(ctx.counterSeries, registration.gstin, kind, date)
    : nextNumber(entries, registration.gstin, kind, date)
  const due = dueDate(date, order.settlement === 'cash' ? 0 : terms.days)
  return {
    ...(ctx.receipt?.tender && { tender: ctx.receipt.tender }),
    number, kind, date, order, terms, due, facts: { ...facts, reference: number }, result, totals, info,
    legalName: tax.company.legalName, tradingName: tax.brand?.currentName ?? '',
  }
}
