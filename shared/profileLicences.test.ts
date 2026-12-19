import { expect, test } from 'vitest'
import { licences } from './profile/licences'
import { expiry, matchingSites, reviewGaps } from './profile/statutory'
import type { Site } from './site'

const sample = { kind: 'FSSAI', number: '01234567890123' }
const today = '2026-12-01'
test.each([
  { through: '2026-11-30', from: today }, { through: '2026-02-30' }, { number: '123' },
  { kind: 'Other' }, { kind: 'Other', other: 'GSTIN' }, { kind: 'Other', other: 'GST' },
  { kind: 'Other', other: 'permit', number: '27ABCDE1234F1Z5' }, { kind: 'GSTIN' },
])('rejects invalid dates, licence detail or duplicate GST input %j', fields => {
  expect(licences.safeParse({ ...sample, ...fields }).success).toBe(false)
})
test('renewal reminders include today and day 60 across the year boundary', () => {
  expect(licences.safeParse(sample).success).toBe(true)
  expect(expiry(undefined, today)).toBe('No expiry recorded')
  expect(expiry('2026-11-30', today)).toBe('Expired')
  expect(expiry(today, today)).toBe('Due for renewal')
  expect(expiry('2027-01-30', today)).toBe('Due for renewal')
  expect(expiry('2027-01-31', today)).toBe('Later')
})
test('several bakery sites remain distinct and missing periods need review', () => {
  const area = { id: '1', companyId: 'test', createdAt: today, location: 'Shop', stateCode: '27' }
  const sites: Site[] = [
    { ...area, code: 'BAK', activities: ['bakery'] }, { ...area, id: '2', code: 'NEW', activities: ['bakery', 'retail'] },
  ]
  expect(matchingSites(sites, 'bakery')).toEqual(sites)
  expect(matchingSites(sites, 'NEW')).toEqual([sites[1]])
  expect(matchingSites(sites, 'cafe')).toEqual([])
  expect(reviewGaps([], sites, [], today)).toContain('BAK · GST status on this date')
})
