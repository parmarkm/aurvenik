import { references } from './purchaseIndex'
import { materialKey } from '../materials'
import { procurementStatus } from '../procurement'
import { fitsCredit, supplierTerms, type CreditTerms, type SupplierBook } from './supplierCredit'

type Price = {
  source: 'quote' | 'invoice'
  reference: string
  asOf: string
  basisQuantity: number
  gross: number
}
export type SupplierOption = CreditTerms & Omit<Price, 'gross'> & {
  cost: number
  eligibleCredit: boolean
  late: boolean
}
type PriceIndex = Map<string, Map<string, Price>>

function remember(index: PriceIndex, key: string, code: string, price: Price) {
  const rates = index.get(code) ?? new Map<string, Price>()
  const existing = rates.get(key)
  if (existing && existing.asOf >= price.asOf) return
  rates.set(key, price)
  index.set(code, rates)
}

function invoices({ bills }: SupplierBook, today: string) {
  const index: PriceIndex = new Map()
  const newest = [...bills].sort((a, b) => b.receivedAt.localeCompare(a.receivedAt) || b.operationId.localeCompare(a.operationId))
  for (const bill of newest) {
    if (bill.invoiceDate > today) continue
    const prices = new Map<string, Price>()
    for (const line of bill.lines) {
      const price: Price = prices.get(line.code) ?? {
        source: 'invoice', reference: bill.invoiceNumber, asOf: bill.invoiceDate, basisQuantity: 0, gross: 0,
      }
      price.basisQuantity = Math.round((price.basisQuantity + line.quantity) * 1000) / 1000
      price.gross += line.amount + line.tax
      prices.set(line.code, price)
    }
    for (const [code, price] of prices) remember(index, materialKey(bill.supplier), code, price)
  }
  return index
}

function quotations({ procurement = [], bills }: SupplierBook, today: string) {
  const index: PriceIndex = new Map()
  const related = references(procurement)
  for (const quote of [...procurement].sort((a, b) => b.number - a.number)) {
    if (quote.action !== 'quote' || quote.date > today || (quote.validUntil && quote.validUntil < today)) continue
    if (procurementStatus(quote, related(quote.operationId, quote.indentId), bills) !== 'open') continue
    for (const line of quote.lines) {
      remember(index, materialKey(quote.supplier), line.code, {
        source: 'quote', reference: quote.reference, asOf: quote.date,
        gross: line.amount + line.tax, basisQuantity: line.quantity,
      })
    }
  }
  return index
}

function estimate(terms: CreditTerms, price: Price, quantity: number, daysLeft?: number): SupplierOption | undefined {
  // Round once across all lots on the source document, in whole paise.
  const { gross, ...basis } = price
  const units = BigInt(Math.round(price.basisQuantity * 1000))
  const cost = Number((BigInt(gross) * BigInt(quantity) * 1000n + units / 2n) / units)
  if (!Number.isSafeInteger(cost) || cost <= 0) return
  const late = daysLeft !== undefined && terms.leadDays !== undefined && terms.leadDays > daysLeft
  return { ...terms, ...basis, cost, eligibleCredit: fitsCredit(terms, cost), late }
}

function timing(option: SupplierOption, daysLeft?: number) {
  if (daysLeft === undefined) return 0
  if (option.leadDays === undefined) return 1
  return option.late ? 2 : 0
}

function priority(a: SupplierOption, b: SupplierOption, daysLeft?: number) {
  return timing(a, daysLeft) - timing(b, daysLeft)
    || a.cost - b.cost
    || Number(b.eligibleCredit) - Number(a.eligibleCredit)
    || (b.eligibleCredit && a.eligibleCredit ? b.creditDays! - a.creditDays! : 0)
    || (a.leadDays ?? Infinity) - (b.leadDays ?? Infinity)
    || a.supplier.localeCompare(b.supplier)
}

// Prepare once for the complete material list. Never treat an estimated price as a binding offer.
export function prepareSuppliers(book: SupplierBook, today: string) {
  const terms = supplierTerms(book)
  const quotes = quotations(book, today)
  const paid = invoices(book, today)
  return (code: string, quantity: number, daysLeft?: number) => {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) return []
    const options: SupplierOption[] = []
    const rates = new Map([...paid.get(code) ?? [], ...quotes.get(code) ?? []])
    for (const [key, price] of rates) {
      const profile = terms.get(key)
      const result = profile && estimate(profile, price, quantity, daysLeft)
      if (result) options.push(result)
    }
    return options.sort((a, b) => priority(a, b, daysLeft))
  }
}

export function supplierOptions(book: SupplierBook, code: string, quantity: number, today: string, daysLeft?: number) {
  return prepareSuppliers(book, today)(code, quantity, daysLeft)
}
