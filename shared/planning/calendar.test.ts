import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { calendarLimit, calendarPeriods, periodKey } from './calendar'

const diwali = { id: randomUUID(), type: 'festival' as const, name: 'Diwali', start: '2026-11-07', end: '2026-11-10' }
const prior = { ...diwali, id: randomUUID(), name: ' DIWALI ', start: '2025-10-20', end: '2025-10-20' }
const winter = { ...diwali, id: randomUUID(), type: 'season' as const, name: 'Winter', start: '2026-11-01', end: '2027-02-28' }

test('normalize a moving festival, overlapping season and single day without guessing its yearly recurrence', () => {
  const periods = calendarPeriods.parse([diwali, prior, winter])
  expect(periods).toEqual([{ ...prior, name: 'DIWALI' }, winter, diwali])
  expect(periodKey(prior)).toBe(periodKey(diwali))
  expect(periodKey(prior)).not.toBe(periodKey({ ...prior, type: 'season' }))
  expect(calendarPeriods.parse(periods)).toEqual(periods)
})

test('reject repeated IDs, duplicate and overlapping dates for the same name including the last day', () => {
  expect(calendarPeriods.safeParse([diwali, { ...winter, id: diwali.id }]).success).toBe(false)
  expect(calendarPeriods.safeParse([diwali, { ...diwali, id: prior.id }]).success).toBe(false)
  const next = { ...prior, start: diwali.end, end: '2026-11-15' }
  expect(calendarPeriods.safeParse([next, diwali]).success).toBe(false)
  expect(calendarPeriods.safeParse([{ ...next, start: '2026-11-11' }, diwali]).success).toBe(true)
})

test.each([
  { name: '  ' }, { name: ' two\nlines' }, { name: 'A'.repeat(65) }, { type: 'party' },
  { start: '2026-11-11' }, { start: '2026-02-29' }, { end: '2027-11-08' }, { ignored: 42 },
])('reject invalid calendar input %o', patch => {
  expect(calendarPeriods.safeParse([{ ...diwali, ...patch }]).success).toBe(false)
})

test('bound the number of periods per calendar', () => {
  const many = Array.from({ length: calendarLimit }, (_, i) => ({ ...winter, id: randomUUID(), name: 'Winter ' + i }))
  expect(calendarPeriods.safeParse(many).success).toBe(true)
  expect(calendarPeriods.safeParse([...many, diwali]).success).toBe(false)
})
