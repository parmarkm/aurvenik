import { taxDecimal, taxUnits, type TaxDocument, type TaxLine, type TaxBook, type TaxComponents } from '../../../shared/tax'

export type CheckDraft = Omit<Partial<TaxDocument>, 'lines'> & { lines?: Partial<TaxLine>[] }
export const components = { cgst: 'CGST', sgst: 'SGST', utgst: 'UTGST', igst: 'IGST', cess: 'Cess' }
export const parts = Object.keys(components) as (keyof TaxComponents)[]
type Actual = Record<keyof TaxComponents, string>

export function draftLine(line: Partial<TaxLine> = {}) {
  const actual = {} as Actual
  for (const key of parts) actual[key] = line.actual ? taxDecimal(line.actual[key]) : ''
  return {
    activity: line.activity ?? 'default', item: line.item ?? '', supply: line.supply ?? '', place: line.place ?? '', placeState: line.placeState ?? '',
    amount: line.amount === undefined ? '' : taxDecimal(line.amount),
    discount: line.discount === undefined ? '0' : taxDecimal(line.discount),
    pricing: line.inclusive === undefined ? '' : line.inclusive ? 'inclusive' : 'exclusive', actual,
  }
}

export function startDraft(seed: CheckDraft) {
  return {
    flow: seed.flow ?? 'sale', reference: seed.reference ?? '', date: seed.date ?? '', siteId: seed.siteId ?? '',
    activity: seed.activity ?? '', counterparty: seed.counterparty ?? '', buyer: seed.buyer ?? '',
    supplierState: seed.supplierState ?? '', shipFrom: seed.shipFrom ?? '', recipientState: seed.recipientState ?? '',
    destinationId: seed.destinationId ?? '', valuation: seed.valuation ?? '', roundRupee: seed.roundRupee ?? false,
    lines: seed.lines?.length ? seed.lines.map(draftLine) : [draftLine()],
  }
}

export type Draft = ReturnType<typeof startDraft>
export type Line = ReturnType<typeof draftLine>
export type Fields = { draft: Draft; change: (patch: Partial<Draft>) => void; book: TaxBook }

function amount(raw: string, field: string) {
  const value = taxUnits(raw)
  if (value === undefined) throw new Error('Check ' + field + '. Use a rupee amount with up to two decimal places.')
  return value
}

function invoiceComponents(values: Actual, n: number) {
  const actual = {} as TaxComponents
  for (const key of parts) actual[key] = amount(values[key], components[key] + ' on line ' + n)
  return actual
}

function lineInput(line: Line, n: number, flow: Draft['flow'], destination: string) {
  const transfer = flow === 'transfer'
  if (!transfer && !line.pricing) throw new Error('Choose pricing on line ' + n + '.')
  return {
    ...(line.activity === 'default' ? {} : { activity: line.activity }),
    item: line.item, supply: transfer ? 'goods' : line.supply,
    amount: amount(line.amount, 'amount on line ' + n),
    discount: transfer ? 0 : amount(line.discount, 'discount on line ' + n),
    inclusive: transfer ? false : line.pricing === 'inclusive',
    place: transfer ? 'delivery' : line.supply === 'restaurant' ? 'performance' : line.place,
    placeState: transfer ? destination : line.placeState,
    ...(flow === 'purchase' ? { actual: invoiceComponents(line.actual, n) } : {}),
  }
}

export const hasGoods = (draft: Draft) => draft.lines.some(line => line.supply === 'goods')

export function input(book: TaxBook, draft: Draft) {
  const site = book.sites.find(s => s.id === draft.siteId)?.stateCode ?? ''
  const destination = book.sites.find(s => s.id === draft.destinationId)?.stateCode ?? ''
  const buyer = draft.flow === 'sale' ? draft.buyer : 'registered'
  const transfer = draft.flow === 'transfer'
  const customer = buyer === 'no-address' ? '' : draft.recipientState
  return {
    ...draft, buyer,
    supplierState: draft.flow === 'purchase' ? draft.supplierState : site,
    shipFrom: transfer ? site : hasGoods(draft) ? draft.shipFrom : '',
    recipientState: transfer ? destination : draft.flow === 'purchase' ? site : customer,
    destinationId: transfer ? draft.destinationId : '',
    valuation: transfer ? draft.valuation : '',
    counterparty: transfer ? '' : draft.counterparty,
    lines: draft.lines.map((line, i) => lineInput(line, i + 1, draft.flow, destination)),
  }
}
