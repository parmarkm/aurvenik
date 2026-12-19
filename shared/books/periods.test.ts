import { expect, test } from 'vitest'
import { type BookEntry, validateChange } from './index'
import { period, periods } from './periods'

const april = period.parse({ kind: 'period', start: '2026-04-01', end: '2026-04-30' })
const current: BookEntry = { id: 'a', companyId: 'c', at: '2026-04-01T00:00Z', actor: 'admin', revision: 1, change: april }

test('ACC-002 inclusive calendar intervals accept adjacent months but reject any shared date', () => {
  const command = (start: string, end: string) => ({ ...april, start, end })
  const may = command('2026-05-01', '2026-05-31')
  expect(validateChange([current], may)).toBeUndefined()
  expect(periods([{ ...current, change: may }, current])).toEqual([april, may])
  for (const item of [april, command('2026-04-30', may.end), command('2026-03-01', april.start),
    command('2026-04-04', '2026-04-04'), command('2026-03-01', may.end)]) {
    expect(validateChange([current], item)).toMatch(/overlap/)
  }
  expect(validateChange([], command(april.end, april.start))).toMatch(/End date/)
  expect(period.safeParse(command('2026-02-29', april.end)).success).toBe(false)
})
