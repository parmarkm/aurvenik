import { expect, test } from 'vitest'
import type { PlanningPeriod } from '../planning/calendar'
import { plusDays } from '../planning/history'
import { estimateDemand, type SalesDay } from './demand'

const today = '2026-11-08'
const before = (date: string, n: number, quantity: number): SalesDay[] =>
  Array.from({ length: n }, (_, i) => ({ day: plusDays(date, -1 - i), quantity }))

function period(start: string, name = 'Diwali', type: PlanningPeriod['type'] = 'festival', days = 1): PlanningPeriod {
  return { id: start + name, start, end: plusDays(start, days - 1), name, type }
}

test('a new product and a partial first day never create a historical rate', () => {
  const empty = { expected: 0, recent: 0, previous: 0, days: 0, sellingDays: 0, confidence: 'low' }
  expect(estimateDemand(today, [], [])).toEqual({ ...empty, soldToday: 0 })
  const sales = [{ day: today, quantity: 6 }, { day: today, quantity: 3 }, { day: '2026-11-09', quantity: 20 }]
  expect(estimateDemand(today, sales, [])).toEqual({ ...empty, soldToday: 9 })
})

test('only elapsed days count, and a known start includes days with no sales', () => {
  const sales = [{ day: '2026-11-07', quantity: 4 }, { day: '2026-11-07', quantity: 10 }]
  expect(estimateDemand(today, sales, [])).toMatchObject({ days: 1, recent: 14, expected: 14, confidence: 'low' })
  expect(estimateDemand(today, sales, [], '2026-11-01')).toEqual({
    days: 7, sellingDays: 1, recent: 2, previous: 0, expected: 2, soldToday: 0, confidence: 'low',
  })
  expect(estimateDemand(today, sales, [], today)).toMatchObject({ days: 0, expected: 0 })
})

test('the latest week and the complete window have equal weight before two weekday samples exist', () => {
  const sales = [...before(today, 7, 4), ...before('2026-11-01', 3, 8), { day: today, quantity: 42 }]
  expect(estimateDemand(today, sales, [])).toEqual({
    days: 10, sellingDays: 10, recent: 4, previous: 8, expected: 5, soldToday: 42, confidence: 'medium',
  })
})

test('four comparable weekdays temper a steady trend and exclude older observations', () => {
  const sales = before(today, 28, 6)
  for (let i = 6; i < 28; i += 7) sales[i].quantity = 20
  sales.push({ day: plusDays(today, -29), quantity: 999 })
  const expected = { days: 28, sellingDays: 28, recent: 8, previous: 8, weekday: 20, expected: 14, confidence: 'high' }
  expect(estimateDemand(today, sales, [])).toMatchObject(expected)
  expect(estimateDemand(today, sales.toReversed(), [])).toEqual(estimateDemand(today, sales, []))
})

test('repeating zero-sale weekdays reduce the forecast without treating missing days as sales', () => {
  const sales = before(today, 14, 7).filter((_, i) => (i + 1) % 7 !== 0)
  expect(estimateDemand(today, sales, [], plusDays(today, -14))).toMatchObject({
    days: 14, sellingDays: 12, recent: 6, previous: 6, weekday: 0, expected: 3, confidence: 'medium',
  })
})

const lastYear = '2025-10-20'
const festival = [period(lastYear), period(today, ' DIWALI ')]
const season = [period('2025-09-01', 'Monsoon', 'season', 7), period('2026-11-01', 'Monsoon', 'season', 15)]
const regular = before(today, 28, 8)
const busyDay = { day: lastYear, quantity: 48 }
const seasonal = [...before('2025-09-01', 28, 10), ...before('2025-09-08', 7, 5)]

test('a moving festival uses its prior sales against its own baseline, capped and never stacked with a season', () => {
  const sales = [...seasonal, ...before(lastYear, 28, 8), busyDay, ...regular]
  const periods = [...season, ...festival]
  const forecast = estimateDemand(today, sales, periods)
  expect(forecast).toMatchObject({
    expected: 12, recent: 8, event: { name: ' DIWALI ', type: 'festival', days: 1, average: 48 },
  })
  expect(estimateDemand(today, sales, periods.toReversed())).toEqual(forecast)
})

test('a quiet season can reduce demand, and a festival with no comparable samples does not mask it', () => {
  expect(estimateDemand(today, [...seasonal, ...regular], [...season, ...festival])).toMatchObject({
    expected: 6, event: { name: 'Monsoon', type: 'season', days: 7, average: 5 },
  })
})

test('a past one-off sale with a short baseline, unmatched periods and future data cannot change demand', () => {
  const sparse = [...before(lastYear, 13, 8), busyDay, ...regular]
  expect(estimateDemand(today, sparse, festival)).toEqual(estimateDemand(today, regular, []))
  const sales = [...before(lastYear, 28, 8), busyDay, ...regular, { day: '2027-01-01', quantity: 100 }]
  const other = [period(lastYear, 'Diwali', 'season'), period(today), period('2027-01-01')]
  expect(estimateDemand(today, sales, other)).toEqual(estimateDemand(today, regular, []))
})
