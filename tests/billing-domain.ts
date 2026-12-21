import { randomUUID } from 'node:crypto'
import { expect } from 'vitest'
import { previewBilling, type BillingContext, type BillChange, type BillEntry, type BillOrder } from '../shared/billing'
import { suggestedCodes } from '../shared/billingJournal'
import type { BookChange } from '../shared/books'
import type { RuleDraft, TaxBook, TaxRule } from '../shared/tax'

export const now = '2026-12-20T06:00:00.000Z'
const companyId = randomUUID()
const siteId = randomUUID()
const period = { from: '2026-04-01', through: '2027-06-30' }
const company = { id: companyId, companyType: 'private-limited' as const, legalName: 'Practice Foods', createdAt: now }
const registration = {
  id: randomUUID(), siteId, ...period, actor: 'owner', status: 'registered' as const, gstin: '27ABCDE1234F1Z5', createdAt: now,
}
const market = { activity: 'wholesale' as const, supply: 'goods' as const }
const basic = { quantity: 1, discount: 0, inclusive: true, placeState: '27' }
const buyer = { name: 'Test Foods', address: 'Test premises', state: '29', pin: '560001', gstin: '29ABCDE1234F1Z5' }
export const retail: BillOrder = {
  siteId, market: 'retail', channel: 'dine-in', settlement: 'cash',
  lines: [{ ...basic, productId: 'coffee', activity: 'cafe', supply: 'restaurant', place: 'performance' }],
}
export const wholesale: BillOrder = {
  siteId, market: 'wholesale', channel: 'delivery', settlement: 'credit', buyer, consent: 'DPDP-1',
  lines: [{ ...basic, ...market, productId: 'bread', place: 'delivery', placeState: '29', inclusive: false }],
}
export const policy = { mapping: suggestedCodes, terms: { advance: 'booking' as const, days: 15 } }

export function rule(change: Partial<RuleDraft> = {}): TaxRule {
  return { id: randomUUID(), companyId, revision: 1, actor: 'owner', at: now, rule: {
    ...period, ...market, siteId, flow: 'sale', item: 'Bread', code: '1905', treatment: 'taxable', gstBps: 500,
    cessBps: 0, reverse: false, reviewer: 'Owner', authority: 'Practice', source: 'Sample', jurisdiction: 'IN',
    conditions: 'Practice', example: '100 plus 5', ...change,
  } }
}

export function draft(ctx: BillingContext, change: BillChange) {
  return { id: randomUUID(), revision: ctx.entries.length, companyId, change }
}

export function approve(ctx: BillingContext, change: BillChange) {
  const input = draft(ctx, change)
  const review = previewBilling(ctx, input)
  expect(previewBilling(ctx, input)).toEqual(review)
  const { terms, document } = review
  const entry: BillEntry = { ...input, document, terms, actor: 'owner', at: ctx.now, revision: input.revision + 1 }
  ctx.entries.push(entry)
  return entry
}

function taxBook(): TaxBook {
  return {
    company, brand: null, checks: [], revision: 2, registrations: [registration],
    rules: [rule(), rule({ item: 'Coffee', activity: 'cafe', supply: 'restaurant', code: '996331' })],
    sites: [{ id: siteId, code: 'CA', companyId, location: 'Cafe', stateCode: '27', createdAt: now,
      activities: ['cafe', 'wholesale', 'retail'] }],
  }
}

function empty(): BillingContext {
  return {
    books: { company, entries: [], revision: 0 }, tax: taxBook(), entries: [], today: now.slice(0, 10), now,
    info: { businessName: 'Practice', address: '', phone: '', footer: '' },
    menu: { revision: 1, products: [
      { id: 'coffee', name: 'Coffee', category: 'Cafe', price: 12000, active: true },
      { id: 'bread', name: 'Bread', category: 'Bakery', price: 6000, active: true },
    ] },
  }
}

export function fixture() {
  const ctx = empty()
  const setup = { kind: 'setup' as const, policy }
  const accounts = previewBilling(ctx, draft(ctx, setup)).accounts!
  approve(ctx, setup)
  const open: BookChange = { kind: 'period', start: period.from, end: period.through }
  ctx.books.entries = [...accounts, open].map((change, revision) => ({
    change, id: randomUUID(), revision: revision + 1, companyId, actor: 'owner', at: now,
  }))
  ctx.books.revision = ctx.books.entries.length
  return ctx
}
