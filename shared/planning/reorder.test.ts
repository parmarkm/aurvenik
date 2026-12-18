import { expect, test } from 'vitest'
import type { InventoryMovement } from '../inventory'
import type { MaterialItem } from '../materialCatalog'
import { historyIndex, plusDays, stockoutDays } from './history'
import { emptyPipeline, type Pipeline } from './pipeline'
import { projectStock } from './projection'
import { rates } from './rates'
import { policy, reorder } from './reorder'

const today = '2026-04-01'
const day = (offset: number) => plusDays(today, offset)
const item: MaterialItem = { name: 'Flour', kind: 'ingredient', category: 'Baking', code: 'F', source: 'starter' }
const movement = (offset: number, quantity: number): InventoryMovement => ({
  ...item, quantity, at: day(offset), type: quantity > 0 ? 'receipt' : 'use', actor: 'chef',
})

function history(...movements: InventoryMovement[]) {
  const view = { balances: [], reviews: [], revision: '1', movements }
  const demand = { today, plans: [], sales: [], linkedCodes: [] }
  return historyIndex([item], view, [], demand).get(item.code)!
}

test('a first-day delivery used in full counts once, including after a prior empty close', () => {
  const ledger = history(
    movement(0, -10), movement(-1, 20), movement(-1, -10),
    movement(-2, 10), movement(-2, -10), movement(-4, 100), movement(-4, -100),
  )
  expect(stockoutDays(ledger.changes, ledger.inflows)).toEqual([day(-4), day(-2), today])
  expect(stockoutDays(ledger.changes)).toEqual([today])
})

test('recent rates include quiet days since the first observation, up to seven days', () => {
  expect(rates(history(), today).rate).toBe(0)
  expect(rates(history(movement(0, 200), movement(0, -100)), today).rate).toBe(100)
  expect(rates(history(movement(-2, 200), movement(0, -90)), today).rate).toBe(30)
  expect(rates(history(movement(-9, 200), movement(0, -140)), today).rate).toBe(20)
  const sold = history()
  sold.sold.set(day(-1), 180)
  expect(rates(sold, today).sold.recent).toBe(90)
})

type Options = {
  pending?: Partial<Pipeline>; available?: number; minimum?: number; shelfLifeDays?: number
  waste?: number; daily?: number[]
}

function plan({ pending = {}, available = 0, minimum, shelfLifeDays, waste = 0, daily = Array(36).fill(100) }: Options) {
  const rules = policy({ ...item, shelfLifeDays }, history(), waste, [])
  const supply = { ...emptyPipeline(), ...pending }
  const projection = projectStock({ today, available, daily, lots: [], arrivals: supply.arrivals, shelfLifeDays })
  return reorder({ today, projection, pending: supply, policy: rules, available, minimum, horizon: 30 })
}

test('dated POs count on arrival, only once and only through the cover window', () => {
  const pending = { ordered: 1_200, arrivals: [{ day: day(6), quantity: 200 }, { day: day(7), quantity: 1_000 }] }
  const result = plan({ pending })
  expect(result).toMatchObject({ through: day(6), quantity: 600, covered: false, urgent: true })
  expect(plan({ pending })).toEqual(result)
})

test('outstanding requests and uncertain deliveries only cover the gap in full together', () => {
  const pending = { indented: 1, undated: 200, overdue: 300, ordered: 500 }
  expect(plan({ pending })).toMatchObject({ shortage: today, quantity: 199, covered: false })
  expect(plan({ pending: { ...pending, indented: 200 } })).toMatchObject({ shortage: today, quantity: 0, covered: true })
})

test('a breached minimum warns independently of the shortage and order dates', () => {
  const daily = Array(36).fill(4)
  const low = plan({ minimum: 1_000, available: 50, daily })
  expect(low).toMatchObject({
    low: true, urgent: false, shortage: day(12), receiveBy: day(11), orderBy: day(9), quantity: 26,
  })
  expect(plan({ minimum: 1_000, daily, waste: 0.5 })).toMatchObject({ urgent: true, quantity: 12 })
  expect(plan({ minimum: 1_000, daily: [0, 0, 30] })).toMatchObject({ urgent: true, quantity: 30 })
  expect(plan({ minimum: 1_000, available: 400, daily })).toMatchObject({ low: true, urgent: false, quantity: 0 })
})

test('with no demand a minimum top-up counts timely supply and has no invented deadline', () => {
  const arrivals = [{ day: day(6), quantity: 100 }, { day: day(7), quantity: 500 }]
  const pending = { arrivals, ordered: 600, indented: 50 }
  const options = { minimum: 500, available: 100, daily: Array(36).fill(0), pending }
  const result = plan(options)
  expect(result).toMatchObject({ low: true, urgent: true, quantity: 250, late: false, through: day(6) })
  expect(result.orderBy).toBeUndefined()
  expect(result.receiveBy).toBeUndefined()
  expect(result.shortage).toBeUndefined()
  expect(plan({ ...options, waste: 0.01 })).toMatchObject({ low: true, urgent: false, quantity: 0 })
  expect(plan({ ...options, shelfLifeDays: 90 })).toMatchObject({ low: true, urgent: false, quantity: 0 })
})

test('estimated shelf life also prevents a blind top-up and leaves historical records in place', () => {
  const ledger = history()
  ledger.lifetimes.push({ day: day(-5), days: 2 }, { day: today, days: 4 })
  const snapshot = structuredClone(ledger)
  expect(policy(item, ledger, 0, [])).toMatchObject({ life: 2, allowMinimum: false })
  expect(ledger).toEqual(snapshot)
})

test('a supplier who can only arrive on the shortage day misses the requested buffer', () => {
  const result = plan({ available: 200 })
  expect(result).toMatchObject({ shortage: day(2), receiveBy: day(1), orderBy: day(-1), urgent: true, late: true })
})
