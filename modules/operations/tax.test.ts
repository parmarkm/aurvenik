import { afterEach, expect, onTestFinished, test, vi } from 'vitest'
import { taxPrompt } from '../../shared/taxPrompt'
import { localOnly, localOperation } from '../../shared/operations'
import { checkRoute } from '../../server/assistant/promptAccess'
import { buildSignedInApp } from '../../tests/fixture-app'
import { counterFixture } from '../../tests/menu-fixture'

const rule = 'Add sale GST rule for BREAD at CAF retail HSN 1905 5% from 2026-04-01 through 2027-03-31'
const check = 'Check sale GST at CAF retail on 2026-05-01 for BREAD ₹105 inclusive goods delivery 27'
const replacement = 'Replace GST rule #1 from 2026-07-01 at 8.15%'
const details = 'Explain the tax on this order'
const ask = (prompt: string) => ({ method: 'POST', url: '/api/assistant', payload: { prompt } }) as const

afterEach(() => vi.unstubAllGlobals())

test('GST-007 an explicit site activity on one sale line leaves other lines unchanged', () => {
  const mixed = check + ' + Tea ₹120 exclusive restaurant performance 27 activity cafe'
  const document = taxPrompt(mixed)?.document
  expect(document?.activity).toBe('retail')
  expect(document?.lines?.[0]).not.toHaveProperty('activity')
  expect(document?.lines?.[1]).toMatchObject({ item: 'Tea', activity: 'cafe', supply: 'restaurant' })
  expect(taxPrompt(mixed.replace('sale', 'purchase'))).toBeUndefined()
  expect(taxPrompt(mixed + 'x')).toBeUndefined()
})

test('GST-007 dated edits preserve the specified classification, scope and rates, leaving evidence to the Owner', () => {
  expect(taxPrompt(rule)).toEqual({ action: 'add', siteCode: 'CAF', rule: {
    item: 'BREAD', flow: 'sale', activity: 'retail', supply: 'goods', code: '1905', treatment: 'taxable',
    gstBps: 500, cessBps: 0, reverse: false, from: '2026-04-01', through: '2027-03-31',
  } })
  expect(taxPrompt(replacement)).toEqual({
    action: 'replace', number: 1, rule: { from: '2026-07-01', treatment: 'taxable', gstBps: 815 },
  })
  const service = rule.replace('retail HSN 1905 5%', 'café restaurant SAC 996331 2.51% plus cess 1.01% reverse charge')
  expect(taxPrompt(service)?.rule).toMatchObject({
    activity: 'cafe', supply: 'restaurant', code: '996331', gstBps: 251, cessBps: 101, reverse: true,
  })
  expect(taxPrompt(rule.replace('5%', 'exempt'))?.rule).toMatchObject({ treatment: 'exempt', gstBps: 0 })
  expect(taxPrompt(rule.replace('sale', 'purchase').replace('1905', '0101'))?.rule).toMatchObject({ flow: 'purchase', code: '0101' })
  expect(taxPrompt(replacement.replace('8.15%', 'non-gst'))?.rule).toMatchObject({ reverse: false, gstBps: 0, cessBps: 0 })
})

test('GST-007 multi-line drafts are exact, repeatable and all-or-nothing', () => {
  const text = check + ' + Coffee ₹110.05 exclusive discount ₹10.03 restaurant performance 29'
  const result = taxPrompt(text)
  expect(taxPrompt(text)).toEqual(result)
  expect(result).toEqual({ action: 'check', siteCode: 'CAF', document: {
    flow: 'sale', date: '2026-05-01', activity: 'retail', lines: [
      { item: 'BREAD', amount: 10500, discount: 0, inclusive: true, supply: 'goods', place: 'delivery', placeState: '27' },
      { item: 'Coffee', amount: 11005, discount: 1003, inclusive: false, supply: 'restaurant', place: 'performance', placeState: '29' },
    ],
  } })
  expect(taxPrompt(text + ' + Milk')).toBeUndefined()
  expect(taxPrompt(text.replace('110.05', '110.001'))).toBeUndefined()
  expect(taxPrompt(text.replace('110.05', '1.10'))).toBeUndefined()
})

test('GST-007 purchases leave supplier evidence blank and transfers distinguish source and destination', () => {
  const purchase = taxPrompt(check.replace('sale', 'purchase'))?.document
  expect(purchase).toMatchObject({ flow: 'purchase', lines: [{ item: 'BREAD' }] })
  expect(purchase?.lines?.[0]).not.toHaveProperty('actual')
  expect(taxPrompt('Check transfer GST from bak to caf on 2026-05-01')).toEqual({
    action: 'check', siteCode: 'BAK', destinationCode: 'CAF', document: { flow: 'transfer', date: '2026-05-01' },
  })
  expect(taxPrompt('Explain GST check #2')).toEqual({ action: 'explain', number: 2 })
  expect(taxPrompt('Please explain the tax on this order.')).toEqual({ action: 'order' })
})

test.each([
  'Add GST rule with password 1234', rule + ' and save', rule.replace('5%', '0%'), rule.replace('1905', '190'),
  rule.replace('2026-04-01', '2027-04-01'), rule.replace('2026-04-01', '2026-02-29'),
  rule.replace('5%', 'nil plus cess 1%'), check.replace('inclusive', 'unknown'),
  'Check transfer GST from BAK to BAK on 2026-05-01', 'Explain GST check #0', 'Replace GST rule #1 and approve',
  'What is the HSN of ING-0001?', 'Place of supply for Jane', 'Use reverse charge',
  rule.replace('HSN 1905', 'SAC 998812'), check.replace('delivery 27', 'handover 99'), 'What is the S.A.C. of this item?',
  'Add tＡx rule', 'This sale has CGST, SGST and cess', 'Tax on Coffee', 'Check GST\nand save',
])('GST-007 unsupported requests cannot reach a model through any assistant handler: %s', text => {
  expect(taxPrompt(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  for (const path of ['', '/batch', '/menu', '/recipe', '/hold', '/order']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('GST-007 valid commands stay in authorized Books and other local owners still handle tax facts', () => {
  expect(() => checkRoute('', details, 'cashier')).toThrow(/account/)
  expect(() => checkRoute('', replacement, 'executive-chef')).toThrow(/account/)
  expect(checkRoute('/recipe', rule, 'admin')).toEqual({ invalid: true })
  expect(localOperation('Edit supplier City Mill with GSTIN 29ABCDE1234F1Z1')?.id).toBe('procurement.supplier')
  expect(localOperation('Which GSTIN applies to the bakery?')?.id).toBe('profile.show.licences')
  expect(localOperation('Record site BAK as registered with GSTIN 27ABCDE1234F1Z5 from 2026-04-01 through 2027-03-31')?.id)
    .toBe('company.recordRegistration')
})

test.each([true, false])('GST-007 no model requests or writes on prompt dispatch, provider configured %s', async enabled => {
  const model = { baseUrl: 'http://localhost:4000', model: 'default' }
  const tax = { read: vi.fn(), saveRule: vi.fn(), saveCheck: vi.fn() }
  const store = {
    ...counterFixture(), checkout: vi.fn(), settings: { read: async () => ({}), write: vi.fn() },
    today: vi.fn(), tax,
  }
  const app = buildSignedInApp(store, enabled ? model : undefined)
  onTestFinished(() => app.close())
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  for (const text of [details, rule, check, replacement, 'Show GST history', 'Explain GST check #2']) {
    expect((await app.inject(ask(text))).json()).toEqual({ task: 'books' })
  }
  expect((await app.inject(ask('Set tax on private invoice XYZ to 50%'))).statusCode).toBe(422)
  for (const operation of [...Object.values(tax), store.checkout, store.today, fetch]) expect(operation).not.toHaveBeenCalled()
})
