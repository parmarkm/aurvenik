import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { alertPrompt } from '../../../shared/planning/prompt'
import { calendarChanges, preparePeriod, putPeriod } from './calendarDraft'

const first = { id: randomUUID(), type: 'festival' as const, name: 'Diwali', start: '2025-10-20', end: '2025-10-20' }
const next = { ...first, id: randomUUID(), start: '2026-11-08', end: '2026-11-08' }

function form(start: string, end = '') {
  const data = new FormData()
  data.set('name', ' Diwali ')
  data.set('type', 'festival')
  data.set('start', start)
  data.set('end', end)
  return data
}

test('single-day entry defaults the end and preserves the matching date from last year', () => {
  const periods = [first]
  expect(putPeriod(periods, next.id, form(next.start)).data).toEqual([first, next])
  expect(putPeriod(periods, next.id, form(first.start)).success).toBe(false)
  expect(periods).toEqual([first])
})

test('review only includes actual additions, removals and changes with prior dates', () => {
  const before = [first, next]
  const end = '2026-11-10'
  const updated = putPeriod(before, next.id, form(next.start, end)).data!
  expect(calendarChanges(before, updated)).toEqual([{ action: 'Change', previous: next, period: { ...next, end } }])
  expect(calendarChanges([first], [next])).toEqual([{ action: 'Add', period: next }, { action: 'Remove', period: first }])
  expect(calendarChanges(before, putPeriod(updated, next.id, form(next.start)).data!)).toEqual([])
})

test('an exact period draft selects one year, preserves the identifier and stages a removal without writes', () => {
  const before = [first, next]
  const change = alertPrompt('Change festival Diwali starting 2026-11-08 to 2026-11-09 through 2026-11-12')
  const proposed = preparePeriod(before, change?.period)
  const expected = putPeriod(before, next.id, form('2026-11-09', '2026-11-12')).data!
  expect(proposed.editor?.current).toEqual(expected[1])
  expect(proposed.periods).toEqual([first, next])
  const remove = alertPrompt('Remove festival Diwali starting 2026-11-08')
  expect(preparePeriod(before, remove?.period).periods).toEqual([first])
  expect(preparePeriod([first], remove?.period).error).toMatch(/original first day/)
  expect(preparePeriod([next, next], remove?.period).error).toMatch(/original first day/)
  expect(before).toEqual([first, next])
})
