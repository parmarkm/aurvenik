import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test, vi } from 'vitest'
import { defaultSettings } from '../../shared/settings'
import type { CheckInput, RuleInput } from '../../shared/tax'
import { buildSignedInApp } from '../../tests/fixture-app'
import { installActivity } from './activity'
import { openStore } from './index'
import { taxStore } from './tax'
import * as brand from './tradingBrand'

const path = '/api/company/tax'
const owner = 'fixture-owner'
const clock = () => new Date('2026-12-20T08:00Z')
const period = { from: '2026-04-01', through: '2027-03-31' }
type Store = Awaited<ReturnType<typeof openStore>>

async function prepare(store: Store): Promise<RuleInput> {
  const company = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Example Foods Private Limited',
  }, owner)
  const companyId = company.id
  await store.company.linkBrand({ id: randomUUID(), companyId, name: 'Aurvenik' }, owner)
  const site = await store.company.addSite({
    id: randomUUID(), companyId, code: 'CAF', activities: ['retail'], location: 'Mumbai', stateCode: '27',
  }, owner)
  await store.company.recordRegistration({
    id: randomUUID(), siteId: site.id, ...period, status: 'registered', gstin: '27ABCDE1234F1Z5',
  }, owner)
  return { companyId, id: randomUUID(), revision: 0, rule: {
    ...period, activity: 'retail', flow: 'sale', supply: 'goods', siteId: site.id, item: 'Practice loaf',
    code: '1905', treatment: 'taxable', gstBps: 500, cessBps: 0, reverse: false,
    authority: 'Practice', source: 'Exercise 1', jurisdiction: 'Local', conditions: 'Retail sale',
    example: 'Tax of 5 on 100', reviewer: 'Qualified reviewer',
  } }
}

function check({ rule, companyId }: RuleInput): CheckInput {
  return { companyId, id: randomUUID(), revision: 1, tradingName: 'Aurvenik', document: {
    siteId: rule.siteId, activity: rule.activity, flow: rule.flow, date: '2026-12-10', buyer: 'address',
    reference: 'Sample 10', destinationId: '', valuation: '', roundRupee: false, counterparty: 'Private recipient',
    supplierState: '27', shipFrom: '27', recipientState: '27', lines: [{
      item: rule.item, supply: 'goods', place: 'delivery', placeState: '27', amount: 10000, discount: 0, inclusive: false,
    }],
  } }
}

async function setup() {
  const store = await openStore(undefined, clock)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await app.close(); await store.close() })
  const put = (action: 'rules' | 'checks', payload: object) => app.inject({ method: 'PUT', url: path + '/' + action, payload })
  return { store, app, put }
}

test('GST-006 approval validates ownership, conflicts, registration, rule and document evidence', async () => {
  const { store, put } = await setup()
  const input = await prepare(store)
  const { rule } = input
  for (const fields of [{ actor: 'someone' }, { at: clock().toISOString() }, { rule: { ...rule, source: '' } },
    { rule: { ...rule, siteId: randomUUID() } }, { rule: { ...rule, from: '2026-03-31' } }]) {
    expect((await put('rules', { ...input, ...fields })).statusCode).toBe(400)
  }
  expect((await put('rules', { ...input, companyId: randomUUID() })).statusCode).toBe(409)
  const saved = await put('rules', input)
  expect(saved.json()).toEqual({ ...input, revision: 1, actor: owner, at: clock().toISOString() })
  const draft = check(input)
  expect((await put('checks', { ...draft, tradingName: 'Wrong' })).statusCode).toBe(409)
  expect((await put('checks', { ...draft, id: input.id })).statusCode).toBe(409)
  expect((await put('checks', { ...draft, result: { payable: 1 } })).statusCode).toBe(400)
  expect((await put('checks', { ...draft, document: { ...draft.document, date: '2026-03-28' } })).statusCode).toBe(400)
  expect((await put('rules', { ...input, id: randomUUID() })).statusCode).toBe(409)
  await expect(store.tax.saveRule(input, 'another-owner')).rejects.toMatchObject({ statusCode: 409 })
  expect((await store.tax.read()).revision).toBe(1)
})

test('GST-006 repeated approvals save one rule, one computed document and two redacted audit rows', async () => {
  const { store, app, put } = await setup()
  const input = await prepare(store)
  const books = await store.books.books()
  const [first, retry] = await Promise.all([put('rules', input), put('rules', input)])
  expect(first.json()).toEqual(retry.json())
  const draft = check(input)
  const [saved, same] = await Promise.all([put('checks', draft), put('checks', draft)])
  expect(saved.json()).toMatchObject({ ...draft, revision: 2, actor: owner, legalName: 'Example Foods Private Limited',
    result: { totals: { payable: 10500, tax: { cgst: 250, sgst: 250 } }, lines: [{ rule: first.json() }] } })
  expect(same.json()).toEqual(saved.json())
  expect((await app.inject(path)).json()).toMatchObject({ rules: [first.json()], checks: [saved.json()], revision: 2 })
  const changed = { ...draft, document: { ...draft.document, reference: 'Changed' } }
  expect((await put('checks', changed)).statusCode).toBe(409)
  await expect(store.tax.saveCheck(draft, 'another-owner')).rejects.toMatchObject({ statusCode: 409 })
  const { events } = await store.activity.read({ search: 'Practice GST' })
  expect(events).toMatchObject([{ actor: owner, links: [draft.id, input.companyId] }, { actor: owner, links: [input.id, input.companyId] }])
  expect(JSON.stringify(events)).not.toMatch(/recipient|loaf|Example Foods|Exercise 1|1905|27ABCDE1234F1Z5/)
  expect(await store.books.books()).toEqual(books)
  expect((await store.today()).count).toBe(0)
})

async function failAudit(dir: string, input: CheckInput) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    await installActivity(db, clock)
    await client.exec(`ALTER TABLE operator_activity ADD CONSTRAINT fail_tax CHECK (action <> 'Practice GST check saved')`)
    await expect(taxStore(db, clock).saveCheck(input, owner)).rejects.toThrow()
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT fail_tax')
  } finally {
    await client.close()
  }
}

test('GST-006 failed audit rolls back, restored approval survives change of rule and brand across restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'tax-practice-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const initial = await openStore(dir, clock)
  const input = await prepare(initial)
  await initial.tax.saveRule(input, owner)
  const draft = check(input)
  await initial.close()
  await failAudit(dir, draft)
  const store = await openStore(dir, clock)
  expect((await store.tax.read()).checks).toEqual([])
  const original = await store.tax.saveCheck(draft, owner)
  await store.tax.saveRule({ ...input, id: randomUUID(), revision: 2,
    rule: { ...input.rule, replaces: input.id, from: '2026-12-01', gstBps: 1200 } }, owner)
  await store.settings.write('general', { ...defaultSettings.general, businessName: 'Other name' })
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  expect(await reopened.tax.saveCheck(draft, owner)).toEqual(original)
  expect((await reopened.tax.read()).checks).toEqual([original])
  expect((await reopened.activity.read({ search: draft.id })).events).toHaveLength(1)
}, 90_000)

test('GST-006 standalone assessment preserves legal identity even if the brand reader returns no link', async () => {
  const { store } = await setup()
  const input = await prepare(store)
  await store.tax.saveRule(input, owner)
  const reader = vi.spyOn(brand, 'readTradingBrand').mockResolvedValueOnce(null)
  onTestFinished(() => { reader.mockRestore() })
  const saved = await store.tax.saveCheck({ ...check(input), tradingName: '' }, owner)
  expect(saved).toMatchObject({ legalName: 'Example Foods Private Limited', tradingName: '' })
})
