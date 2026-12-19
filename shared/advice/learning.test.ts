import { expect, test } from 'vitest'
import { plusDays } from '../planning/history'
import { exclusion, learnForecast, type ForecastDay } from './learning'

function day(index: number, changes: Partial<ForecastDay> = {}): ForecastDay {
  const date = plusDays('2026-12-01', index)
  return {
    day: date, capturedAt: date + 'T01:00:00.000Z',
    base: 10, forecast: 12, sold: 12, suggested: 6, planned: 12, produced: 11, waste: 1,
    constrained: false, trading: true, late: false, event: false, ...changes,
  }
}

function week(changes: Partial<ForecastDay> = {}) {
  return Array.from({ length: 7 }, (_, i) => day(i, changes))
}

test('no captured days gives no error estimate, and six days can be scored without changing demand', () => {
  expect(learnForecast(10, [], false)).toEqual({ base: 10, adjustment: 0, expected: 10, history: [], samples: 0 })
  expect(learnForecast(10, week().slice(1), false)).toMatchObject({
    expected: 10, adjustment: 0, samples: 6, meanError: 0, baseError: 2,
  })
})

test('saved forecasts are scored against paid sales, while learning always starts with the original base', () => {
  const history = week()
  const before = structuredClone(history)
  const result = learnForecast(10, history, false)
  expect(result).toEqual({
    validation: { baseline: 2, proposed: 0 },
    base: 10, expected: 12, adjustment: 2, samples: 7, history: before.toReversed(), meanError: 0, baseError: 2,
  })
  expect(learnForecast(10, history.toReversed(), false)).toEqual(result)
  expect(learnForecast(10, history, false)).toEqual(result)
  expect(history).toEqual(before)
})

test('unknown demand, events and captures after sales stay visible without influencing learning or scoring', () => {
  const excluded = [
    day(7, { constrained: true }), day(8, { late: true }),
    day(9, { trading: false }), day(10, { event: true }),
  ].map(record => ({ ...record, sold: 0 }))
  expect(excluded.map(exclusion)).toEqual(['constrained', 'late', 'closed', 'event'])
  expect(learnForecast(10, [...week(), ...excluded], false)).toMatchObject({
    samples: 7, meanError: 0, baseError: 2, adjustment: 2,
    history: [...week(), ...excluded].toReversed(),
  })
  expect(learnForecast(10, excluded, false).meanError).toBeUndefined()
  expect(learnForecast(10, [...week().slice(1), ...excluded], false).adjustment).toBe(0)
})

test('a zero sale on a trading day can be measured, and errors use absolute quantities', () => {
  const result = learnForecast(10, [day(0, { sold: 0 }), day(1, { sold: 13 })], false)
  expect(result).toMatchObject({ samples: 2, meanError: 6.5, baseError: 6.5 })
})

test.each([10, 11, 9])('no adjustment when a two-unit correction ties or loses on the newest days with sales of %i', sold => {
  const history = week()
  for (const row of history.slice(-3)) row.sold = sold
  expect(learnForecast(10, history, false).adjustment).toBe(0)
})

test('a single unusual day cannot drive the median, and validation sales cannot change the size of the correction', () => {
  const history = week({ sold: 11 })
  history[0].sold = 999
  for (const row of history.slice(-3)) row.sold = 99
  expect(learnForecast(10, history, false).adjustment).toBe(1)
})

test.each([[0, -2], [100, 2]])('sales of %i give at most a 20 percent adjustment for a whole unit forecast', (sold, adjustment) => {
  const history = week({ sold })
  expect(learnForecast(14, history, false).adjustment).toBe(adjustment)
  expect(learnForecast(14, history, true).adjustment).toBe(0)
  expect(learnForecast(4, history, false).expected).toBe(4)
  expect(learnForecast(0, history, false).expected).toBe(0)
})

test('validation respects the limit for each historical base, even when today has a larger forecast', () => {
  const history = week()
  for (const row of history.slice(-3)) row.base = 4
  expect(learnForecast(10, history, false).adjustment).toBe(0)
})

test.each([1, -1])('half-unit median errors round toward zero for corrections in direction %i', direction => {
  const history = week({ sold: 10 + 2 * direction })
  for (const row of history.slice(0, 2)) row.sold = 10 + direction
  expect(learnForecast(10, history, false).adjustment).toBe(direction)
})
