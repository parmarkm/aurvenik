import type { MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { PriceRequest } from '../../../shared/materialPrices'
import { materialKey } from '../../../shared/materials'
import { selected } from '../bills/billDraft'
import { money } from '../../format'

type Cost = { quantity: bigint; amount: bigint }
export type PriceFilter = { code: string; supplier: string; from: string; to: string }
export type Purchase = Cost & { day: string; number: string; supplier: string; id: string; received: string }
export type DayRate = { day: string; rate: number }
export type PriceReport = { days: DayRate[]; average: number; change: number; unit: string }

export function supplierNames(bills: MaterialBill[]) {
  const names = new Map<string, string>()
  for (const bill of bills) names.set(materialKey(bill.supplier), bill.supplier)
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}

export function startPrices(items: MaterialItem[], bills: MaterialBill[], request: PriceRequest = {}): PriceFilter {
  const { item, supplier = '', from = '', to = '' } = request
  const latest = bills.reduce<MaterialBill | undefined>((found, bill) =>
    !found || found.invoiceDate < bill.invoiceDate ? bill : found, undefined)
  const code = item ? selected(items, item)?.code ?? '' : latest?.lines[0].code ?? ''
  return { code, supplier: materialKey(supplier), from, to }
}

function add(total: Cost, line: { quantity: number | bigint; amount: number | bigint }) {
  return { quantity: total.quantity + BigInt(line.quantity), amount: total.amount + BigInt(line.amount) }
}

const zero = { quantity: 0n, amount: 0n }

// One observation per invoice, even if the material was split across multiple lots.
export function priceRows(bills: MaterialBill[], filter: PriceFilter): Purchase[] {
  const { code, supplier, from, to } = filter
  const rows: Purchase[] = []
  for (const bill of bills) {
    const { invoiceDate: day, invoiceNumber: number, receivedAt: received, operationId: id } = bill
    if ((from && day < from) || (to && day > to)) continue
    if (supplier && materialKey(bill.supplier) !== supplier) continue
    const cost = bill.lines.filter(line => line.code === code).reduce(add, zero)
    if (cost.quantity) rows.push({ ...cost, day, number, supplier: bill.supplier, id, received })
  }
  return rows.sort((a, b) => a.day.localeCompare(b.day) || a.received.localeCompare(b.received) || a.id.localeCompare(b.id))
}

// Divide exact amounts only after summing. Preserve fractional paise for the graph.
export function rateOf(cost: Cost, kind: MaterialItem['kind']) {
  return Number(cost.amount * (kind === 'ingredient' ? 1000n : 1n)) / Number(cost.quantity)
}

export function priceText(paise: number) {
  return paise < 1 ? '< ₹0.01' : money(paise)
}

export function priceReport(rows: Purchase[], kind: MaterialItem['kind']): PriceReport | undefined {
  if (!rows.length) return
  const totals = new Map<string, Cost>()
  for (const row of rows) totals.set(row.day, add(totals.get(row.day) ?? zero, row))
  const days = Array.from(totals, ([day, cost]) => ({ day, rate: rateOf(cost, kind) }))
  const average = rateOf(rows.reduce(add, zero), kind)
  const change = (days[days.length - 1].rate / days[0].rate - 1) * 100
  return { days, average, change, unit: kind === 'ingredient' ? 'kg' : 'unit' }
}
