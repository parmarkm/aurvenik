import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { taxDecimal, taxUnits } from './decimal'
import { activeThrough, findRule, ruleInputSchema, ruleSchema, validateRule } from './rules'
import type { RuleDraft, TaxBook, TaxDocument, TaxRule } from './types'

const companyId = randomUUID()
const siteId = randomUUID()
const rule: RuleDraft = {
  siteId, activity: 'retail', flow: 'sale', supply: 'goods', item: 'Test Loaf', code: '1905',
  from: '2026-01-01', through: '2026-12-31', treatment: 'taxable', gstBps: 500, cessBps: 0, reverse: false,
  authority: 'Training', source: 'Exercise 1', jurisdiction: 'Domestic', conditions: 'Sample goods',
  example: '100 + 5 = 105', reviewer: 'Training owner',
}

const first: TaxRule = { revision: 1, id: randomUUID(), companyId, rule, actor: 'owner', at: '2026-03-01T00:00:00Z' }
const book: TaxBook = {
  revision: 1, company: { id: companyId, legalName: 'Example', companyType: 'private-limited', createdAt: first.at },
  sites: [{ id: siteId, companyId, code: 'CAF', location: 'Mumbai', stateCode: '27', activities: ['retail'], createdAt: first.at }],
  registrations: [{ id: randomUUID(), siteId, status: 'registered', from: rule.from, through: rule.through,
    gstin: '27ABCDE1234F1Z5', actor: 'owner', createdAt: first.at }],
  brand: null, rules: [first], checks: [],
}

const line = { supply: 'goods' as const, item: ' Test   LOAF ', place: 'delivery' as const, placeState: '27',
  amount: 10000, discount: 0, inclusive: false }
const document: TaxDocument = {
  date: rule.from, flow: 'sale', activity: 'retail', siteId, lines: [line], reference: 'Practice',
  supplierState: '27', recipientState: '27', shipFrom: '27', buyer: 'registered', counterparty: 'Demo',
  destinationId: '', valuation: '', roundRupee: false,
}
const next = { ...rule, replaces: first.id, from: '2026-07-01', gstBps: 800 }
const second = { ...first, id: randomUUID(), revision: 2, rule: next }
const revised = { ...book, rules: [first, second], revision: 2 }

test.each(['authority', 'source', 'jurisdiction', 'conditions', 'example', 'reviewer'])(
  'refuses blank %s even when supplied by a client outside the editor', key => {
    expect(ruleSchema.safeParse({ ...rule, [key]: '   ' }).success).toBe(false)
  },
)

test.each([
  { code: '12345' }, { supply: 'restaurant', code: '1905' }, { treatment: 'exempt' }, { gstBps: 0 },
  { treatment: 'nil', gstBps: 0, reverse: true }, { cessBps: 10001 }, { gstBps: 1.25 },
  { through: '2025-12-31' }, { from: '2026-02-29' }, { item: 'a\nb' }, { applied: true },
])('strict classification and interval %j', fields => {
  expect(ruleSchema.safeParse({ ...rule, ...fields }).success).toBe(false)
})

test('the approval command never accepts its own signature or timestamp', () => {
  const command = { revision: 0, companyId, id: first.id, rule }
  expect(ruleInputSchema.parse(command)).toEqual(command)
  expect(ruleInputSchema.safeParse(first).success).toBe(false)
})

test('exact scope, normalized reference and explicit intervals protect the dated default', () => {
  expect(() => validateRule({ ...book, rules: [] }, rule)).not.toThrow()
  expect(() => validateRule(book, { ...rule, item: line.item })).toThrow(/already/)
  expect(() => validateRule(book, { ...rule, flow: 'purchase' })).not.toThrow()
  expect(() => validateRule(book, { ...rule, supply: 'restaurant', code: '996331' })).not.toThrow()
  expect(() => validateRule(book, { ...rule, activity: 'wholesale' })).toThrow(/activity/)
  expect(() => validateRule(book, { ...rule, through: '2027-01-01' })).toThrow(/registration/)
  expect(() => validateRule({ ...book, company: null }, rule)).toThrow()
  expect(() => findRule(book, { ...document, flow: 'purchase' }, line)).toThrow(/No matching/)
  expect(() => findRule({ ...book, rules: [first, first] }, document, line)).toThrow(/Conflicting/)
})

test('later replacements preserve earlier dates, disallow forks and retain fully superseded rows', () => {
  validateRule(book, next)
  expect(activeThrough(revised, first)).toBe('2026-06-30')
  expect(findRule(revised, document, line)).toBe(first)
  expect(findRule(revised, { ...document, date: '2026-06-30' }, line)).toBe(first)
  for (const date of [next.from, next.through]) expect(findRule(revised, { ...document, date }, line)).toBe(second)
  expect(() => findRule(revised, { ...document, date: '2027-01-01' }, line)).toThrow()
  expect(() => validateRule(book, { ...next, item: 'Other product' })).toThrow()
  expect(() => validateRule(book, { ...next, through: '2026-08-01' })).toThrow()
  expect(() => validateRule(revised, next)).toThrow()
  const third = { ...next, replaces: second.id }
  validateRule(revised, third)
  expect(activeThrough({ ...revised, rules: [...revised.rules, { ...first, id: randomUUID(), rule: third }] }, second)).toBe('')
  expect(first.rule.through).toBe('2026-12-31')
})

test('lossless rupee and rate conversion refuses truncation and overflow', () => {
  for (const value of [0, 1, 115, 500, 123456, Number.MAX_SAFE_INTEGER]) expect(taxUnits(taxDecimal(value))).toBe(value)
  for (const text of ['', '1.005', '1e3', '-1', '90071992547409.92']) expect(taxUnits(text)).toBeUndefined()
  expect(taxDecimal(-1)).toBe('-0.01')
})
