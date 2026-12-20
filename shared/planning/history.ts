import { lotDates } from './lotDates'
import type { InventoryView } from '../inventory'
import type { MaterialItem } from '../materialCatalog'
import type { MaterialBill } from '../materialBills'
import { materialKey } from '../materials'
import type { PlanningDemand } from './demand'

export const elapsed = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)
export const plusDays = (date: string, count: number) => new Date(Date.parse(date) + count * 86400000).toISOString().slice(0, 10)
export const localDay = (stamp: string) => new Date(Date.parse(stamp) + 330 * 60000).toISOString().slice(0, 10)
export const identity = (item: Pick<MaterialItem, 'name' | 'kind'>) => item.kind + ':' + materialKey(item.name)

type Series = Map<string, number>
type Cost = { amount: number; quantity: number }
export type History = {
  usage: Series; sold: Series; plans: Series; disposal: Series; changes: Series
  inflows: Set<string>; costs: Map<string, Cost>; lifetimes: { day: string; days: number }[]
}

function blank(): History {
  return {
    usage: new Map(), sold: new Map(), disposal: new Map(), plans: new Map(),
    changes: new Map(), inflows: new Set(), costs: new Map(), lifetimes: [],
  }
}

function increment(rows: Series, day: string, quantity: number) {
  rows.set(day, (rows.get(day) ?? 0) + quantity)
}

function purchases(index: Map<string, History>, bills: MaterialBill[], today: string) {
  for (const bill of bills) {
    const day = bill.invoiceDate
    const arrived = localDay(bill.receivedAt)
    if (day > today || arrived > today) continue
    for (const line of bill.lines) {
      const history = index.get(line.code)
      if (!history) continue
      const cost = history.costs.get(day) ?? { amount: 0, quantity: 0 }
      cost.amount += line.amount
      cost.quantity = Math.round((cost.quantity + line.quantity) * 1000) / 1000
      history.costs.set(day, cost)
    }
  }
}

// A receipt consumed before close can leave a zero daily delta. Count the close
// once, without inferring further stockouts on days that just stayed empty.
export function stockoutDays(changes: Series, inflows?: Set<string>) {
  const days: string[] = []
  let onHand = 0
  for (const [day, delta] of [...changes].sort(([a], [b]) => a.localeCompare(b))) {
    const hadStock = onHand > 0 || (onHand === 0 && inflows?.has(day))
    onHand = Math.round((onHand + delta) * 1000) / 1000
    if (hadStock && onHand <= 0) days.push(day)
  }
  return days
}

export function historyIndex(items: MaterialItem[], view: InventoryView, bills: MaterialBill[], demand: PlanningDemand) {
  const index = new Map(items.map(item => [item.code, blank()]))
  const codes = new Map(items.map(item => [identity(item), item.code]))
  for (const row of view.movements) {
    const history = index.get(codes.get(identity(row)) ?? '')
    const day = localDay(row.at)
    if (!history || day > demand.today) continue
    increment(history.changes, day, row.quantity)
    if (row.quantity > 0) history.inflows.add(day)
    if (row.type === 'use') increment(history.usage, day, -row.quantity)
    if (row.type === 'disposal') increment(history.disposal, day, -row.quantity)
  }
  for (const { code, day, quantity } of demand.sales) index.get(code)?.sold.set(day, quantity)
  for (const { code, day, quantity } of demand.plans) index.get(code)?.plans.set(day, quantity)
  purchases(index, bills, demand.today)
  for (const { code, expiry, receivedAt } of lotDates(view, bills).values()) {
    const day = localDay(receivedAt)
    if (day <= demand.today && day <= expiry) index.get(code)?.lifetimes.push({ day, days: 1 + elapsed(day, expiry) })
  }
  return index
}

export function priceHistory({ costs }: History, kind: MaterialItem['kind']) {
  const multiplier = kind === 'ingredient' ? 1000 : 1
  return [...costs].map(([day, { amount, quantity }]) => ({ day, rate: amount / quantity * multiplier }))
}

export function lifetime(history: History) {
  const days = history.lifetimes.toSorted((a, b) => b.day.localeCompare(a.day)).slice(0, 5).map(row => row.days)
  return days.sort((a, b) => a - b)[Math.floor((days.length - 1) / 2)] as number | undefined
}
