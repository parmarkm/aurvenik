import type { InventoryView } from '../inventory'
import { planningKeys, type MaterialItem } from '../materialCatalog'
import type { MaterialBill } from '../materialBills'
import type { MaterialSettlement } from '../materialSettlement'
import type { ProcurementRecord } from '../procurement'
import type { PlanningCalendar } from './calendar'
import { cycleSignals } from './cycles'
import type { PlanningDemand } from './demand'
import { elapsed, historyIndex, identity, plusDays, priceHistory, stockoutDays, type History } from './history'
import { emptyPipeline, pendingByCode } from './pipeline'
import { projectStock, usableLots } from './projection'
import { rates, requirements } from './rates'
import { policy, reorder } from './reorder'
import { prepareSuppliers } from './suppliers'

type Book = {
  items: MaterialItem[]; view: InventoryView; bills: MaterialBill[]; settlements: MaterialSettlement[]
  procurement: ProcurementRecord[]; calendar: PlanningCalendar
}

function prepare(book: Book, demand: PlanningDemand) {
  const { view, bills, items, procurement, calendar } = book
  const { today, linkedCodes } = demand
  return {
    today, periods: calendar.periods, linked: new Set(linkedCodes),
    balances: new Map(view.balances.map(row => [identity(row), row])),
    history: historyIndex(items, view, bills, demand), pending: pendingByCode(procurement, bills, today),
    lots: usableLots(view, bills), suppliers: prepareSuppliers(book, today),
  }
}

type Inputs = ReturnType<typeof prepare>

function project(data: Inputs, item: MaterialItem, history: History, available: number) {
  const { today, periods } = data
  const pending = data.pending.get(item.code) ?? emptyPipeline()
  const trend = rates(history, today)
  const rules = policy(item, history, trend.lossShare, data.suppliers(item.code, 1000))
  const horizon = Math.max(30, rules.lead + rules.usableBuffer + 1)
  const length = horizon + rules.cycle - 1
  const { factorFor, ...cycles } = cycleSignals({
    today, periods, horizon: length - 1, since: trend.first, usage: history.usage, sold: history.sold,
    stockouts: stockoutDays(history.changes, history.inflows), prices: priceHistory(history, item.kind),
  })
  const dates = Array.from({ length }, (_, i) => plusDays(today, i))
  const daily = requirements(history, dates, trend.rate, factorFor)
  const lots = data.lots.get(item.code) ?? []
  const projection = projectStock({ today, available, lots, arrivals: pending.arrivals, daily, shelfLifeDays: rules.life })
  const plan = reorder({ today, projection, pending, available, minimum: item.reorderLevel, policy: rules, horizon })
  return { pending, trend, rules, horizon, cycles, projection, plan, lots }
}

function outlook(data: Inputs, item: MaterialItem, history: History) {
  const { code } = item
  const balance = data.balances.get(identity(item))
  const available = balance?.available ?? 0
  const { projection, plan, trend, pending, rules, cycles, horizon, lots } = project(data, item, history, available)
  const deadline = plan.receiveBy ? elapsed(data.today, plan.receiveBy) : undefined
  const suppliers = data.suppliers(code, plan.quantity, deadline)
  const losses = projection.losses.filter(row => elapsed(data.today, row.expiry) < horizon)
  const expiring = losses.reduce((sum, row) => sum + row.quantity, 0)
  const seasonal = cycles.contexts.some(c => c.stockouts || c.expensiveDays || c.factor !== 1)
  const expired = balance?.expired ?? 0
  const attention = !!(expired || plan.low || plan.urgent || plan.shortage || expiring || trend.waste || seasonal || pending.overdue || cycles.highPrice)
  return {
    code, available, expired, trend, rules, plan, cycles, suppliers, pending, horizon, attention,
    expiring, firstLoss: losses[0]?.expiry, planned: history.plans.get(data.today) ?? 0,
    undated: Math.max(0, available - lots.reduce((sum, lot) => sum + lot.quantity, 0)),
    week: projection.days.slice(0, 7),
  }
}

export type Outlook = ReturnType<typeof outlook>
export type Forecast = { today: string; rows: Outlook[]; alerts: number; urgent: number }

function order(a: Outlook, b: Outlook) {
  return Number(b.plan.urgent) - Number(a.plan.urgent) || Number(b.attention) - Number(a.attention)
    || (a.plan.orderBy ?? 'z').localeCompare(b.plan.orderBy ?? 'z')
    || (a.firstLoss ?? 'z').localeCompare(b.firstLoss ?? 'z') || a.code.localeCompare(b.code)
}

export function forecast(book: Book, demand: PlanningDemand): Forecast {
  const data = prepare(book, demand)
  const rows: Outlook[] = []
  for (const item of book.items) {
    const history = data.history.get(item.code)!
    const used = history.changes.size || history.plans.size || history.sold.size || data.linked.has(item.code)
    const configured = item.reorderLevel !== undefined || planningKeys.some(key => item[key] !== undefined)
    if (used || data.pending.has(item.code) || configured || item.source === 'custom') {
      rows.push(outlook(data, item, history))
    }
  }
  return {
    today: data.today, rows: rows.sort(order),
    alerts: rows.filter(row => row.attention).length, urgent: rows.filter(row => row.plan.urgent).length,
  }
}
