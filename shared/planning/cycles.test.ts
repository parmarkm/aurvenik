import { expect, test } from 'vitest'
import type { PlanningPeriod } from './calendar'
import { plusDays } from './history'
import { cycleSignals, type CycleInput } from './cycles'

const inputs = (patch: Partial<CycleInput> = {}): CycleInput => ({
  today: '2026-11-01', horizon: 14, periods: [], prices: [], stockouts: [], usage: new Map(), sold: new Map(), ...patch,
})
const festival = (day: string, name = 'Diwali'): PlanningPeriod => ({
  type: 'festival', id: day, name, start: day, end: day,
})
const season = (year: number, name = 'Winter'): PlanningPeriod => ({
  type: 'season', id: String(year), name, start: year + '-11-01', end: year + '-11-30',
})
const periods = [festival('2025-10-20'), festival('2026-11-08', ' DiWaLi ')]
const seasons = [season(2025), season(2026)]
const run = (day: string, amount: number, length = 28) =>
  Array.from({ length }, (_, offset) => [plusDays(day, offset), amount] as const)
const month = (year: number, amount: number) => [...run(year + '-10-04', 100), ...run(year + '-11-01', amount, 30)]
const prices = [{ day: '2025-10-01', rate: 80 }, { day: '2025-10-18', rate: 120 }, { day: '2025-10-20', rate: 115 }]

test('prices compare daily net rates against earlier purchase days only, independent of input order', () => {
  const rows = [...prices.toReversed(), { day: '2027-01-01', rate: 900 }]
  const input = inputs({ prices: rows, stockouts: ['2027-10-20', '2025-12-12', '2025-01-01'] })
  const signals = cycleSignals(input)
  expect(signals).toMatchObject({
    latestPrice: prices[2], typicalPrice: 100, highPrice: true, lastExpensive: prices[2], lastStockout: '2025-12-12',
  })
  expect(cycleSignals(input).latestPrice).toEqual(signals.latestPrice)
  expect(rows[0]).toEqual(prices[2])
  const cheaper = cycleSignals(inputs({ prices: [...rows, { day: '2026-01-02', rate: 75 }] }))
  expect(cheaper).toMatchObject({ highPrice: false, lastExpensive: prices[2], typicalPrice: 115 })
})

test('price baseline uses the most recent twelve purchase days before the current price', () => {
  const rows = run('2025-01-01', 900).concat(run('2025-03-01', 100, 12)).map(([day, rate]) => ({ day, rate }))
  const signals = cycleSignals(inputs({ prices: [...rows, { day: '2026-11-01', rate: 114.99 }] }))
  expect(signals).toMatchObject({ typicalPrice: 100, highPrice: false })
  expect(signals.lastExpensive).toBeUndefined()
})

test('new materials and sparse history have no invented cycles, festivals or price warnings', () => {
  const signals = cycleSignals(inputs({ prices: prices.slice(0, 2), periods: [periods[1]] }))
  expect(signals.typicalPrice).toBeUndefined()
  expect(signals.lastStockout).toBeUndefined()
  expect(signals.highPrice).toBe(false)
  expect(signals.contexts).toMatchObject([{ name: ' DiWaLi ', previousPeriods: 0, demandSamples: 0, factor: 1 }])
  expect(signals.factorFor('2026-11-08')).toBe(1)
  expect(cycleSignals(inputs()).contexts).toEqual([])
})

test('a festival moves across months, retaining observed shortage and high-price days once', () => {
  const sold = new Map([...run('2025-09-22', 100), ['2025-10-20', 200]])
  const signals = cycleSignals(inputs({
    sold, prices, stockouts: ['2025-10-20', '2025-10-20'], periods: [...periods, festival('2025-10-19', 'Other')],
  }))
  expect(signals.contexts).toMatchObject([{
    type: 'festival', factor: 1.5, previousPeriods: 1, demandSamples: 1, stockouts: 1, expensiveDays: 1,
    lastStockout: '2025-10-20', lastExpensive: prices[2],
  }])
  expect(signals.factorFor('2026-11-07')).toBe(1)
  expect(signals.factorFor('2026-11-08')).toBe(1.5)
  expect(signals.factorFor('2026-11-09')).toBe(1)
})

test('one quiet season reduces demand, but a shortage during the period blocks that reduction', () => {
  const input = inputs({ periods: seasons, usage: new Map(month(2025, 50)) })
  const signals = cycleSignals(input)
  expect(signals.contexts.find(s => s.type === 'season')).toMatchObject({ demandSamples: 1, factor: 0.75 })
  expect(signals.factorFor('2026-11-15')).toBe(0.75)
  expect(signals.factorFor('2026-11-16')).toBe(1)
  const short = cycleSignals({ ...input, stockouts: ['2025-11-16'] })
  expect(short.factorFor('2026-11-15')).toBe(1)
})

test('a weak one-day event cannot justify a cut and a very short baseline cannot justify an increase', () => {
  const sold = new Map([...run('2025-09-22', 100), ['2025-10-20', 20]])
  expect(cycleSignals(inputs({ periods, sold })).contexts[0].demandSamples).toBe(0)
  sold.set('2025-10-20', 200)
  const sparse = cycleSignals(inputs({ periods, sold, since: '2025-10-14' }))
  expect(sparse.contexts[0]).toMatchObject({ previousPeriods: 1, demandSamples: 0, factor: 1 })
})

test('forecast does not read low demand into a long gap in record keeping', () => {
  const usage = new Map([...run('2025-10-04', 100), ...run('2025-11-01', 100, 3)])
  const result = cycleSignals(inputs({ usage, periods: seasons }))
  expect(result.contexts[0]).toMatchObject({ previousPeriods: 1, demandSamples: 0, factor: 1 })
})

test('season and festival overlap with a monthly signal, choosing just one factor and no duplicate sales', () => {
  const usage = new Map([...month(2025, 50), ['2025-10-20', 200]])
  const sold = new Map(usage)
  const signals = cycleSignals(inputs({ periods: [...periods, ...seasons], usage, sold }))
  expect(signals.factorFor('2026-11-08')).toBe(1.5)
  expect(signals.factorFor('2026-11-10')).toBe(0.75)
  expect(signals.contexts.map(row => row.type).sort()).toEqual(['festival', 'month', 'season'])
})

test('monthly fallback spans year boundaries, dampens prior years and bounds the adjustment', () => {
  const usage = new Map([...month(2024, 30), ...month(2025, 40), ...run('2025-12-04', 100), ...run('2026-01-01', 400)])
  const result = cycleSignals(inputs({ horizon: 65, usage }))
  expect(result.contexts).toMatchObject([
    { type: 'month', name: 'November', factor: 0.7, previousPeriods: 2, demandSamples: 2 },
    { type: 'month', name: 'December', factor: 1.5 },
    { type: 'month', name: 'January', factor: 1.5, start: '2027-01-01', end: '2027-01-31' },
  ])
  expect(result.factorFor('2026-12-30')).toBe(1.5)
  expect(result.factorFor('2027-01-01')).toBe(1.5)
})

test('prior leap day remains part of February and does not leak into March', () => {
  const signals = cycleSignals(inputs({ today: '2025-02-26', stockouts: ['2024-02-29'] }))
  expect(signals.contexts).toMatchObject([{ name: 'February', end: '2025-02-28', stockouts: 1 }])
})
