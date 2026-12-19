import { expect, test } from 'vitest'
import { previewMapping, type MappingSource } from './mapping'
import type { Registration } from './registration'
import type { Site } from './site'

const createdAt = '2026-02-01T12:00:00.000Z'
const company = { id: 'company', legalName: 'Sample Foods', companyType: 'private-limited' as const, createdAt }
const bakery: Site = {
  id: 'bakery', code: 'BAK', companyId: company.id, location: 'Basement', stateCode: '27', activities: ['bakery'], createdAt,
}
const cafe: Site = { ...bakery, code: 'CAF', id: 'cafe', activities: ['cafe', 'retail'] }
const day = '2026-02-01'
const period: Registration = {
  id: 'one', siteId: cafe.id, from: day, through: day, status: 'unregistered', gstin: '', actor: 'owner', createdAt,
}
const sale: MappingSource = { kind: 'sale', date: day, reference: 'Receipt #1', amount: 18000 }
const batch: MappingSource = { kind: 'batch', date: day, reference: 'Batch #1', amount: 10 }
const bill: MappingSource = { kind: 'bill', date: day, reference: 'Mill · A', amount: 118000 }
const base = { company, linked: true, sites: [bakery, cafe], periods: [period], sources: [sale, bill, batch] }

test('empty, incomplete and ambiguous setup never manufacture a site match', () => {
  expect(previewMapping({ ...base, sources: [] })).toMatchObject({ rows: [], pages: 1, page: 1 })
  for (const context of [{ company: null }, { linked: false }, { sites: [] }]) {
    expect(previewMapping({ ...base, ...context }).rows.every(row => row.reason && !row.siteCode)).toBe(true)
  }
  const other = { ...cafe, id: 'second', code: 'SHOP' }
  const result = previewMapping({ ...base, sites: [...base.sites, other] })
  expect(result.rows[0]).toMatchObject({ siteCode: null, reason: 'Several sites match.' })
})

test('registration and location are independent requirements on each source date', () => {
  const result = previewMapping(base)
  expect(result.rows[0]).toMatchObject({ siteCode: 'CAF', status: 'unregistered', reason: null })
  expect(result.rows[1]).toMatchObject({ siteCode: null, reason: 'Receiving site unknown.' })
  expect(result.rows[2]).toMatchObject({ siteCode: 'BAK', status: 'unknown', reason: expect.any(String) })
  const single = previewMapping({ ...base, sites: [cafe] })
  expect(single.rows[1]).toMatchObject({ siteCode: 'CAF', reason: null, amount: 118000 })
  const missing = previewMapping({ ...base, sources: [{ ...sale, date: '' }] })
  expect(missing.rows[0]).toMatchObject({ siteCode: 'CAF', status: 'unknown', reason: 'Missing source date.' })
})

test('each page reconciles the complete source totals, with units separate from money', () => {
  const sources = Array.from({ length: 20 }, (_, index) => ({ ...sale, reference: 'Receipt ' + index }))
  const context = { ...base, sources: [...sources, { ...sale, date: '2026-02-02' }, bill, batch] }
  const first = previewMapping(context)
  const last = previewMapping(context, 2)
  expect(first.rows).toHaveLength(20)
  expect(last.rows).toHaveLength(3)
  expect(last.groups).toEqual(first.groups)
  expect(first.groups[0]).toEqual({
    kind: 'sale', source: { count: 21, total: 378000 }, candidate: { count: 20, total: 360000 },
    unresolved: { count: 1, total: 18000 },
  })
  expect(first.groups[2].source).toEqual({ count: 1, total: 10 })
  expect(previewMapping(context, 999)).toEqual(last)
  expect(previewMapping(context)).toEqual(first)
})

test('unrepresentable amounts fail closed instead of displaying a rounded total', () => {
  const large = { ...sale, amount: Number.MAX_SAFE_INTEGER }
  expect(() => previewMapping({ ...base, sources: [large, sale] })).toThrow('exact control totals')
})
