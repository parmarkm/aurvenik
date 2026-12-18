import { expect, test } from 'vitest'
import type { InventoryMovement } from '../inventory'
import type { MaterialBill } from '../materialBills'
import type { MaterialItem } from '../materialCatalog'
import type { ProcurementRecord } from '../procurement'
import type { PlanningDemand } from './demand'
import { forecast } from './forecast'
import { plusDays } from './history'

const today = '2026-11-01'
const day = (offset: number) => plusDays(today, offset)
const flour = { name: 'Wheat flour', kind: 'ingredient' as const }
const code = 'ING-0001'
const item: MaterialItem = { ...flour, code, category: 'Flour', source: 'starter' }
const bag: MaterialItem = { code: 'PKG-0001', name: 'Bread bag', kind: 'packaging', category: 'Bags', source: 'starter' }
const actor = 'baker'
const supplier = 'Mill'
const demand: PlanningDemand = { today, sales: [], plans: [], linkedCodes: [] }

function movement(type: InventoryMovement['type'], quantity: number, date: string): InventoryMovement {
  return { ...flour, actor, type, quantity, at: date + 'T08:00:00+05:30' }
}

function book(available: number, settings: Partial<MaterialItem> = {}, usedDays = 7, disposed = 0): Parameters<typeof forecast>[0] {
  const used = 100 * usedDays
  const received = used + available + disposed
  const movements = [movement('receipt', received, day(Math.min(0, 1 - usedDays)))]
  for (let offset = 1 - usedDays; offset <= 0; offset++) movements.push(movement('use', -100, day(offset)))
  if (disposed) movements.push(movement('disposal', -disposed, today))
  const balance = { ...flour, key: 'wheat flour', received, used, adjusted: 0, disposed, pending: 0, onHand: available, available }
  return {
    items: [{ ...item, ...settings }], bills: [], procurement: [], settlements: [],
    view: { balances: [balance], movements, reviews: [], revision: 'demo' }, calendar: { revision: 0, periods: [] },
  }
}

function bill(date: string, quantity: number, amount: number, expiry?: string): MaterialBill {
  return {
    supplier, invoiceDate: date, invoiceNumber: date, operationId: date, receivedAt: date + 'T09:00:00+05:30', receivedBy: actor,
    lines: [{ ...flour, code, quantity, amount, expiry, receiptId: date, tax: 0 }], subtotal: amount, tax: 0, total: amount,
  }
}

function order(neededBy: string, quantity: number): ProcurementRecord {
  return {
    operationId: 'po', action: 'order', actor, number: 1, createdAt: day(-2) + 'T08:00:00Z', neededBy, supplier,
    lines: [{ code, quantity, amount: quantity * 10, tax: 0 }],
  }
}

test('bread sales inform the timing of replenishment without counting baked flour twice or mutating stock', () => {
  const data = book(400, { leadDays: 2, safetyDays: 1, coverDays: 7 })
  const sales = Array.from({ length: 7 }, (_, i) => ({ code, quantity: 100, day: day(-i) }))
  const original = structuredClone(data)
  const report = forecast(data, { ...demand, sales })
  expect(report).toMatchObject({ today, alerts: 1, urgent: 0 })
  const [row] = report.rows
  expect(row.trend).toMatchObject({ rate: 100, usage: { recent: 100 }, sold: { recent: 100 } })
  expect(row.week[0]).toMatchObject({ demand: 0, closing: 400 })
  expect(row.week[1]).toMatchObject({ demand: 100, closing: 300 })
  expect(row.plan).toMatchObject({ empty: day(4), shortage: day(5), receiveBy: day(4), orderBy: day(2), quantity: 700 })
  expect(forecast(data, { ...demand, sales })).toEqual(report)
  expect(data).toEqual(original)
})

test('a first day of actual usage is not diluted by six days of unknown history', () => {
  const [row] = forecast(book(100, {}, 1), demand).rows
  expect(row.trend.rate).toBe(100)
  expect(row.plan).toMatchObject({ urgent: true, shortage: day(2) })
})

test('approved waste cuts the next purchase cycle without increasing the consumption rate', () => {
  const normal = forecast(book(400, { coverDays: 10 }), demand).rows[0]
  const reduced = forecast(book(400, { coverDays: 10 }, 7, 300), demand).rows[0]
  expect(normal.plan.quantity).toBe(1000)
  expect(reduced.trend).toMatchObject({ rate: 100, waste: 300, lossShare: 0.3 })
  expect(reduced.rules.cycle).toBe(7)
  expect(reduced.plan.quantity).toBe(700)
})

test('an expiring lot can cover tomorrow only, and replacement quantities respect fresh shelf life', () => {
  const data = book(350, { shelfLifeDays: 2, safetyDays: 1, leadDays: 1 })
  data.bills.push(bill(day(-6), 1050, 10500, day(1)))
  data.view.lots = [{ receiptId: day(-6), remaining: 350, expired: false }]
  const [row] = forecast(data, demand).rows
  expect(row).toMatchObject({ firstLoss: day(1), expiring: 250, undated: 0 })
  expect(row.week[1]).toMatchObject({ demand: 100, expired: 250, closing: 0 })
  expect(row.plan).toMatchObject({ shortage: day(2), urgent: true, orderBy: today, quantity: 100 })
})

test('a delivery due after the proposed cover period cannot hide a near-term shortage', () => {
  const data = book(100)
  data.procurement.push(order(day(20), 3000))
  const [row] = forecast(data, demand).rows
  expect(row.plan).toMatchObject({ shortage: day(2), quantity: 700, urgent: true })
  expect(row.available).toBe(100)
})

test('only the unbilled balance of a purchase order can extend cover', () => {
  const data = book(100)
  data.procurement.push(order(day(2), 400))
  data.bills.push({ ...bill(today, 100, 1000), orderId: 'po' })
  const [row] = forecast(data, demand).rows
  expect(row.pending.ordered).toBe(300)
  expect(row.week[2].closing).toBe(200)
  expect(row.plan.shortage).toBe(day(5))
})

test('the supplier lead sets the JIT deadline and available credit covers the proposed order', () => {
  const data = book(400)
  data.bills.push(bill(day(-6), 1100, 11000))
  data.procurement.push({
    operationId: 'mill', action: 'supplier', actor, number: 1, createdAt: day(-7) + 'T08:00:00Z',
    active: true, supplier, leadDays: 4, creditDays: 30, creditLimit: 18000,
  })
  const [row] = forecast(data, demand).rows
  expect(row.plan).toMatchObject({ urgent: true, orderBy: today, quantity: 700 })
  expect(row.suppliers).toMatchObject([{ supplier, cost: 7000, availableCredit: 7000, eligibleCredit: true }])
})

test('a linked ingredient with no records needs a count, while dormant catalogue entries stay quiet', () => {
  const data = book(0)
  data.items.push(bag)
  data.view = { revision: 'empty', balances: [], movements: [], reviews: [] }
  expect(forecast(data, demand).rows).toEqual([])
  const linked = forecast(data, { ...demand, linkedCodes: [code] })
  expect(linked).toMatchObject({ alerts: 1, urgent: 0, rows: [{ code, trend: { samples: 0, rate: 0 }, plan: { low: true, quantity: 0 } }] })
  data.items[1].leadDays = 3
  expect(forecast(data, demand).rows).toMatchObject([{ code: bag.code, rules: { lead: 3 }, plan: { quantity: 0 } }])
})

test('an unstarted batch sets a demand floor even before the first sale', () => {
  const data = book(150, {}, 0)
  const [row] = forecast(data, { ...demand, plans: [{ code, day: today, quantity: 350 }] }).rows
  expect(row).toMatchObject({ planned: 350, available: 150, plan: { shortage: today, quantity: 200, urgent: true } })
})

test('a price surge triggers an alert even if enough stock is available for the whole horizon', () => {
  const data = book(4000)
  data.bills = [bill(day(-6), 1000, 10000), bill(day(-5), 1000, 10000), bill(day(-4), 2700, 32400)]
  data.view.movements.splice(0, 1, ...data.bills.map(b => movement('receipt', b.lines[0].quantity, b.invoiceDate)))
  const report = forecast(data, demand)
  expect(report).toMatchObject({ alerts: 1, urgent: 0 })
  expect(report.rows[0]).toMatchObject({
    plan: { quantity: 0 }, cycles: { highPrice: true, typicalPrice: 10000, lastExpensive: { day: day(-4), rate: 12000 } },
  })
})

test('different festival dates transfer prior demand and shortage evidence to the corresponding day only', () => {
  const data = book(400, {}, 28)
  const previous = '2025-10-20'
  data.calendar.periods = [previous, day(2)].map(start => ({ id: start, type: 'festival', name: 'Diwali', start, end: start }))
  data.view.movements.push(movement('receipt', 3000, plusDays(previous, -28)))
  for (let i = 28; i > 0; i--) data.view.movements.push(movement('use', -100, plusDays(previous, -i)))
  data.view.movements.push(movement('use', -200, previous))
  const [row] = forecast(data, demand).rows
  expect(row.cycles.contexts).toContainEqual(expect.objectContaining({ name: 'Diwali', factor: 1.5, stockouts: 1 }))
  expect(row.week.slice(1, 4).map(d => d.demand)).toEqual([100, 150, 100])
  expect(row.plan.shortage).toBe(day(4))
})
