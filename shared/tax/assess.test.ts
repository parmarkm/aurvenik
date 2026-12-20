import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { CompanyError } from '../company'
import { assess, checkInputSchema, documentSchema } from './assess'
import type { RuleDraft, TaxBook, TaxDocument, TaxLine, TaxRule } from './types'

const companyId = randomUUID(), siteId = randomUUID(), destinationId = randomUUID()
const at = '2026-12-20T00:00:00.000Z'
const site = { id: siteId, companyId, stateCode: '27', code: 'CA', location: 'Cafe', createdAt: at }
const date = '2026-12-01', period = { from: date, through: '2026-12-31' }
const registration = { ...period, siteId, id: randomUUID(), status: 'registered' as const, createdAt: at,
  actor: 'owner', gstin: '27ABCDE1234F1Z5' }
const facts: TaxBook = {
  company: { id: companyId, legalName: 'Practice', companyType: 'private-limited', createdAt: at },
  sites: [{ ...site, activities: ['cafe'] }], registrations: [registration], brand: null, checks: [], rules: [], revision: 1,
}
const goods: TaxLine = { item: 'Bread', supply: 'goods', amount: 10000, discount: 0, inclusive: false,
  place: 'delivery', placeState: '27' }
const sale: TaxDocument = {
  activity: 'cafe', siteId, flow: 'sale', date, reference: 'D-10', counterparty: '', supplierState: '27', shipFrom: '27',
  recipientState: '29', buyer: 'registered', destinationId: '', valuation: '', roundRupee: false, lines: [goods],
}

function rule(fields: Partial<RuleDraft> = {}): TaxRule {
  return { id: randomUUID(), companyId, revision: 1, actor: 'owner', at, rule: {
    ...period, item: 'Bread', siteId, flow: 'sale', activity: 'cafe', supply: 'goods', code: '1905', treatment: 'taxable',
    gstBps: 500, cessBps: 0, reverse: false, reviewer: 'Owner', authority: 'Test', source: 'Example', jurisdiction: 'IN',
    conditions: 'Sample', example: '100 plus 5', ...fields,
  } }
}

const book = { ...facts, rules: [rule()] }

test('GST-003 delivery, handover and unregistered invoice address are independent of recipient and dispatch', () => {
  const doc = { ...sale, shipFrom: '04' }
  expect(assess(book, doc).lines[0]).toMatchObject({ placeState: '27', tax: { cgst: 250, sgst: 250 } })
  const handover = { ...goods, place: 'handover' as const, placeState: '04' }
  expect(assess(book, { ...doc, lines: [handover] }).lines[0]).toMatchObject({ placeState: '04', tax: { igst: 500 } })
  expect(assess(book, { ...doc, buyer: 'address' }).lines[0]).toMatchObject({ placeState: '29', levy: 'igst' })
  const walkIn = { ...doc, buyer: 'no-address' as const, recipientState: '', lines: [handover] }
  expect(assess(book, walkIn).lines[0]).toMatchObject({ placeState: '27', levy: 'sgst' })
})

test.each(['04', '26', '31', '35', '38', '07', '01', '34'])('GST-003 local UT and state components for %s', stateCode => {
  const sites = [{ ...book.sites[0], stateCode }]
  const registrations = [{ ...registration, gstin: stateCode + 'ABCDE1234F1Z5' }]
  const doc = { ...sale, supplierState: stateCode, shipFrom: stateCode, lines: [{ ...goods, placeState: stateCode }] }
  const local = ['07', '01', '34'].includes(stateCode) ? 'sgst' : 'utgst'
  expect(assess({ ...book, sites, registrations }, doc).totals?.tax).toMatchObject({ cgst: 250, [local]: 250, igst: 0 })
})

test.each<Partial<TaxDocument>>([
  { date: '2027-01-01' }, { activity: 'bakery' }, { buyer: 'address', recipientState: '' }, { buyer: 'no-address' },
  { lines: [{ ...goods, place: 'handover', placeState: '04' }] },
  { shipFrom: '' }, { supplierState: '29' }, { lines: [{ ...goods, place: 'performance' }] },
  { lines: [{ ...goods, actual: { cgst: 0, sgst: 0, igst: 0, utgst: 0, cess: 0 } }] },
])('GST-003 missing or inconsistent transaction facts require review %#', patch => {
  expect(() => assess(book, { ...sale, ...patch })).toThrow(CompanyError)
})

test.each(['sale', 'purchase', 'transfer'] as const)('GST-004 rejects unsupported line activity for %s', flow => {
  const lines = [{ ...goods, activity: (flow === 'sale' ? 'bakery' : 'cafe') as RuleDraft['activity'] }]
  expect(() => assess(book, { ...sale, flow, lines })).toThrow(/line activity/)
})

test('GST-004 independently priced lines use their own rules, places, charges and supporting evidence', () => {
  const service = rule({ item: 'Tea', supply: 'restaurant', code: '996331', gstBps: 1000 })
  const nil = rule({ item: 'Sample', treatment: 'nil', gstBps: 0 })
  const other = rule({ item: 'Other', treatment: 'non-gst', gstBps: 0 })
  const exempt = rule({ item: 'Gift', treatment: 'exempt', gstBps: 0 })
  const trial = { ...facts, rules: [...book.rules, service, nil, other, exempt] }
  const tea: TaxLine = { ...goods, item: 'Tea', supply: 'restaurant', place: 'performance', placeState: '29' }
  const lines = [goods, tea, ...['Sample', 'Other', 'Gift'].map(item => ({ ...goods, item }))]
  const snapshot = structuredClone(trial)
  const result = assess(trial, { ...sale, lines })
  expect(result).toEqual(assess(trial, { ...sale, lines }))
  expect(snapshot).toEqual(trial)
  expect(result.totals).toMatchObject({ base: 50000, tax: { cgst: 250, sgst: 250, igst: 1000 }, payable: 51500 })
  expect(result.lines[1]).toMatchObject({ rule: service, placeState: '29', levy: 'igst' })
  for (const type of ['Tax invoice', 'Bill of supply', 'Non-GST', 'E-invoice', 'E-way bill']) {
    expect(result.requirements.join(' ')).toContain(type)
  }
  expect(() => assess(book, { ...sale, lines })).toThrow(/Line 2/)
  expect(() => assess(trial, { ...sale, lines: [{ ...tea, place: 'delivery' }] })).toThrow(/performed/)
  expect(() => assess({ ...trial, rules: [...trial.rules, rule()] }, sale)).toThrow(/Conflicting/)
})

test('GST-004 strict inputs reject private overrides, malformed money and overflow', () => {
  const check = { id: randomUUID(), companyId, tradingName: '', revision: 1, document: sale }
  expect(checkInputSchema.parse(check)).toEqual(check)
  expect(checkInputSchema.safeParse({ ...check, result: {} }).success).toBe(false)
  expect(documentSchema.safeParse({ ...sale, lines: Array(31).fill(goods) }).success).toBe(false)
  expect(() => assess(book, { ...sale, lines: [{ ...goods, amount: Number.MAX_SAFE_INTEGER }] })).toThrow(CompanyError)
  for (const patch of [{ gstBps: 100 }, { placeState: '00' }, { amount: -1 }, { amount: 1.2 }, { actual: { cgst: 0 } }]) {
    expect(() => assess(book, { ...sale, lines: [{ ...goods, ...patch }] } as TaxDocument)).toThrow(CompanyError)
  }
})

test('GST-005 purchases must reconcile every actual component including reverse charge', () => {
  const actual = { cgst: 0, sgst: 0, utgst: 0, igst: 500, cess: 0 }
  const purchase: TaxDocument = { ...sale, flow: 'purchase', counterparty: 'Supplier', recipientState: '27',
    supplierState: '29', lines: [{ ...goods, actual }] }
  const trial = { ...facts, rules: [rule({ flow: 'purchase' })] }
  const result = assess(trial, purchase)
  expect(result.totals?.payable).toBe(10500)
  expect(result.requirements.join(' ')).toContain('ITC')
  expect(() => assess(book, purchase)).toThrow(/No matching/)
  expect(() => assess(trial, { ...purchase, lines: [goods] })).toThrow(/supplier tax/)
  expect(() => assess(trial, { ...purchase, counterparty: '' })).toThrow(/supplier/)
  actual.cgst = 1
  actual.igst--
  expect(() => assess(trial, purchase)).toThrow(/CGST differs/)
  const reverse = { ...facts, rules: [rule({ flow: 'purchase', reverse: true })] }
  expect(() => assess(reverse, purchase)).toThrow(/CGST differs/)
  actual.cgst = actual.igst = 0
  expect(assess(reverse, purchase).totals).toMatchObject({ payable: 10000, recipient: 500 })
})

test('GST-005 ordinary movement keeps its evidence and no fiscal numbers', () => {
  const sites = [...facts.sites, { ...facts.sites[0], id: destinationId, code: 'DEST' }]
  const registrations = [registration, { ...registration, id: randomUUID(), siteId: destinationId }]
  const transfer: TaxDocument = { ...sale, flow: 'transfer', recipientState: '27', destinationId }
  const trial = { ...facts, sites, registrations }
  const result = assess(trial, { ...transfer, lines: [{ ...goods, amount: 0 }] })
  expect(result).toMatchObject({ movement: true, lines: [] })
  expect(result.totals).toBeUndefined()
  expect(result.requirements.join(' ')).toContain('challan')
  expect(() => assess(trial, { ...transfer, reference: '' })).toThrow(CompanyError)
  expect(() => assess(trial, { ...transfer, destinationId: siteId })).toThrow(/different receiving/)
  expect(() => assess({ ...trial, registrations: [registration] }, transfer)).toThrow(/registration/)
  registrations[1].gstin = '27ABCDE1234F2Z5'
  expect(() => assess(trial, transfer)).toThrow(/valuation/)
  const valued = { ...transfer, valuation: 'Practice value' }
  expect(() => assess(trial, valued)).toThrow(/No matching/)
  expect(assess({ ...trial, rules: [rule({ flow: 'transfer' })] }, valued).totals?.payable).toBe(10500)
})

test('GST-005 different states require valued IGST, aligned dispatch facts and both registrations', () => {
  const sites = [...facts.sites, { ...facts.sites[0], id: destinationId, code: 'DEST', stateCode: '29' }]
  const receiving = { ...registration, id: randomUUID(), siteId: destinationId, gstin: '29ABCDE1234F1Z5' }
  const trial = { ...facts, sites, registrations: [registration, receiving], rules: [rule({ flow: 'transfer' })] }
  const transfer: TaxDocument = { ...sale, flow: 'transfer', lines: [{ ...goods, placeState: '29' }],
    destinationId, valuation: 'Sample open market value' }
  expect(assess(trial, transfer)).toMatchObject({ movement: false, receiving, totals: { tax: { igst: 500 } } })
  for (const patch of [{ shipFrom: '04' }, { recipientState: '04' }, { lines: [goods] }, { buyer: 'address' as const }]) {
    expect(() => assess(trial, { ...transfer, ...patch })).toThrow(CompanyError)
  }
  const missing = { ...receiving, status: 'unregistered' as const, gstin: '' }
  expect(() => assess({ ...trial, registrations: [registration, missing] }, transfer)).toThrow(/registration/)
})

test('GST-004 a dated replacement changes the exclusive amount extracted from inclusive prices', () => {
  const [prior] = book.rules
  const replacement = rule({ from: '2026-12-15', replaces: prior.id, gstBps: 2000 })
  const trial = { ...facts, rules: [prior, replacement] }
  const doc = { ...sale, lines: [{ ...goods, amount: 12700, discount: 100, inclusive: true }] }
  const earlier = assess(trial, { ...doc, date: '2026-12-14' })
  expect(earlier.lines[0]).toMatchObject({ rule: prior, base: 12000, supplier: 12600 })
  const current = assess(trial, { ...doc, date: replacement.rule.from })
  expect(current.lines[0]).toMatchObject({ rule: replacement, base: 10500, supplier: 12600 })
})
