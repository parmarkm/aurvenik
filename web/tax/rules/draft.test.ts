import { expect, test } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Rules } from './Rules'
import { RuleEditor } from './RuleEditor'
import type { RuleDraft, TaxBook } from '../../../shared/tax'
import { initialFields, reviewedRule, siteChoice, treatmentChoice } from './draft'

const companyId = '77777777-0000-4000-8000-111111111111'
const siteId = '55555555-0000-4000-8000-111111111111'
const at = '2026-01-01T00:00:00Z'
const from = '2026-01-01', through = '2026-12-31'
const book: TaxBook = {
  revision: 0, rules: [], checks: [], brand: null,
  company: { id: companyId, legalName: 'Sample', companyType: 'private-limited', createdAt: at },
  sites: [{ id: siteId, companyId, createdAt: at, code: 'CAF', stateCode: '27', location: 'Counter', activities: ['cafe', 'retail'] }],
  registrations: [{ id: '33333333-0000-4000-8000-111111111111', siteId, from, through,
    status: 'registered', gstin: '27ABCDE1234F1Z5', actor: 'owner', createdAt: at }],
}
const draft: RuleDraft = {
  siteId, from, through, item: 'Sample', code: '1905', flow: 'sale', activity: 'retail', supply: 'goods',
  treatment: 'taxable', gstBps: 525, cessBps: 20, reverse: true, jurisdiction: 'Practice', authority: 'Demo',
  source: 'Practice 1', conditions: 'Exercise only', reviewer: 'Practice owner', example: 'Demo calculation',
}

test('a prompt draft and manual percentage entry produce the same validated values for review', () => {
  const fields = initialFields(draft)
  expect(fields).toMatchObject({ gstBps: '5.25', cessBps: '0.20' })
  expect(reviewedRule(book, fields)).toEqual(draft)
  expect(reviewedRule(book, { ...fields, cessBps: '0.2' })).toEqual(draft)
  expect(book.rules).toEqual([])
})

test('changing treatment clears hidden rates and charge details and requires an explicit rate when taxable again', () => {
  const exempt = { ...initialFields(draft), ...treatmentChoice('exempt') }
  expect(reviewedRule(book, exempt)).toMatchObject({ treatment: 'exempt', gstBps: 0, cessBps: 0, reverse: false })
  expect(() => reviewedRule(book, { ...exempt, ...treatmentChoice('taxable') })).toThrow(/GST rate/)
})

test('changing sites clears an unavailable activity and preserves a valid one', () => {
  expect(siteChoice(book, initialFields(draft), siteId)).toEqual({ siteId, activity: 'retail' })
  expect(siteChoice(book, initialFields({ activity: 'wholesale' }), siteId)).toEqual({ siteId, activity: '' })
})

test.each(['1.999', '101', '-1', '1e2', '.'])('invalid rate %s stays in the editor', rate => {
  const fields = initialFields(draft)
  expect(() => reviewedRule(book, { ...fields, gstBps: rate })).toThrow(/GST rate/)
  expect(() => reviewedRule(book, { ...fields, cessBps: rate })).toThrow(/cess rate/)
})

test('the form checks shared registration and evidence rules before approval', () => {
  const fields = initialFields(draft)
  expect(() => reviewedRule(book, { ...fields, through: '2027-01-01' })).toThrow(/registration/)
  expect(() => reviewedRule(book, { ...fields, source: '  ' })).toThrow(/evidence/)
})

const first = { id: '44444444-0000-4000-8000-111111111111', companyId, revision: 1, rule: draft, actor: 'owner', at }
const replacement = { ...draft, from: '2026-07-01', gstBps: 625, replaces: first.id }

test('a replacement leaves its predecessor visible with the effective cutoff and prior evidence', () => {
  const next = { ...first, id: '66666666-0000-4000-8000-111111111111', revision: 2, rule: replacement }
  const data = { ...book, revision: 2, rules: [first, next] }
  const html = renderToStaticMarkup(createElement(Rules, { book: data, add: () => {}, replace: () => {} }))
  expect(html).toContain('2026-01-01 to 2026-06-30')
  expect(html).toContain('Replaced by #2 from 2026-07-01')
  expect(html).toContain('Previous treatment')
  expect(html).toContain('Replace rule #2')
  expect(html).not.toContain('Replace rule #1')
  expect(html).toContain('Recorded by owner')
  expect(html).toContain('Practice 1')
  expect(data.rules).toEqual([first, next])
})

test('a replacement cannot change the item or end date from the form', () => {
  const data = { ...book, revision: 1, rules: [first] }
  const html = renderToStaticMarkup(createElement(RuleEditor, {
    book: data, initial: replacement, cancel: () => {}, review: () => {},
  }))
  expect(html).toMatch(/Item reference<input [^>]*readOnly=""/i)
  expect(html).toMatch(/Effective through<input [^>]*readOnly=""/i)
  expect(html).toContain('value="6.25"')
})
