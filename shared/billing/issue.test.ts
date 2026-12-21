import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { approve, draft, fixture, now, policy, retail, rule, wholesale } from '../../tests/billing-domain'
import { billApprovalSchema, billingPolicy, billingRows, previewBilling, type BillOrder } from './index'

test('SAL-01 · chart codes stay fixed when future terms change', () => {
  const ctx = fixture()
  const updated = { mapping: policy.mapping, terms: { ...policy.terms, days: 7 } }
  approve(ctx, { kind: 'setup', policy: updated })
  expect(billingPolicy(ctx.entries)).toEqual(updated)
  expect(() => approve(ctx, { kind: 'setup', policy: updated })).toThrow(/already saved/)
  const mapping = { ...policy.mapping, cash: 'NEW' }
  expect(() => approve(ctx, { kind: 'setup', policy: { ...policy, mapping } })).toThrow(/mapping/)
})

test.each<Partial<BillOrder>>([
  { buyer: undefined }, { consent: undefined }, { buyer: { ...wholesale.buyer!, state: '27' } },
  { siteId: randomUUID() }, { lines: [...wholesale.lines, ...wholesale.lines] }, { channel: 'takeaway' },
  { lines: [{ ...wholesale.lines[0], discount: 6000 }] }, { lines: [{ ...wholesale.lines[0], quantity: 0 }] },
  { market: 'retail' }, { lines: [{ ...wholesale.lines[0], productId: 'unknown' }] },
])('SAL-02 · reject incomplete or contradictory business facts %j', fields => {
  expect(() => approve(fixture(), { kind: 'issue', order: { ...wholesale, ...fields } })).toThrow()
})

test('SAL-03 · INR 120 inclusive service and discounted interstate goods agree with Books', () => {
  const ctx = fixture()
  const local = approve(ctx, { kind: 'issue', order: retail }).document!
  expect(local.totals).toMatchObject({ base: 11429, tax: { cgst: 286, sgst: 285, igst: 0 }, payable: 12000 })
  const lines = [{ ...wholesale.lines[0], quantity: 2, discount: 2000 }]
  const input = draft(ctx, { kind: 'issue', order: { ...wholesale, lines } })
  const { document, journal } = previewBilling(ctx, input)
  expect(document?.totals).toMatchObject({ base: 10000, tax: { cgst: 0, sgst: 0, igst: 500 }, payable: 10500 })
  expect(document?.result.lines[0].rule.id).toBe(ctx.tax.rules[0].id)
  expect(document?.due).toBe('2027-01-04')
  expect(journal).toMatchObject({ kind: 'journal', lines: [
    { code: 'AR.DUE', paise: 10500 }, { code: 'AR.SALES', paise: 10000 }, { code: 'OUT.IGST', paise: 500 },
  ] })
})

test('SAL-03 · refuse missing and conflicting rules, reverse charge, non-GST and mixed treatment', () => {
  const ctx = fixture()
  const issue = () => approve(ctx, { kind: 'issue', order: wholesale })
  for (const rules of [[], [rule(), rule()], [rule({ reverse: true })], [rule({ treatment: 'non-gst', gstBps: 0 })]]) {
    ctx.tax.rules = rules
    expect(issue).toThrow()
  }
  ctx.tax.rules = [rule(), rule({ item: 'Coffee', treatment: 'nil', gstBps: 0 })]
  const lines = [...wholesale.lines, { ...wholesale.lines[0], productId: 'coffee' }]
  expect(() => approve(ctx, { kind: 'issue', order: { ...wholesale, lines } })).toThrow(/Separate/)
})

test('SAL-04 · attach a paid receipt once, preserving prices even after a menu update', () => {
  const ctx = fixture()
  const item = { productId: 'coffee', name: 'Coffee', price: 11000, quantity: 1 }
  ctx.receipt = { createdAt: now, number: 1, lines: [item], service: 'Dine in', operationId: randomUUID(), total: 11000 }
  const order = { ...retail, receipt: 1 }
  expect(() => approve(ctx, { kind: 'issue', order: { ...order, channel: 'delivery' } })).toThrow(/service/)
  for (const patch of [{ quantity: 2 }, { discount: 100 }, { inclusive: false }]) {
    const lines = [{ ...retail.lines[0], ...patch }]
    expect(() => approve(ctx, { kind: 'issue', order: { ...order, lines } })).toThrow(/receipt/)
  }
  const saved = approve(ctx, { kind: 'issue', order })
  expect(saved.document?.totals.payable).toBe(11000)
  saved.receipt = 1
  expect(() => approve(ctx, { kind: 'issue', order })).toThrow(/already billed/)
})

test('SAL-05 · separate invoice and bill series reset at April and by GSTIN', () => {
  const ctx = fixture()
  const issue = () => approve(ctx, { kind: 'issue', order: wholesale }).document!
  expect(issue().number).toBe('TI/2026/000001')
  ctx.today = '2027-03-31'
  expect(issue().number).toBe('TI/2026/000002')
  ctx.today = '2027-04-01'
  expect(issue().number).toBe('TI/2027/000001')
  ctx.tax.registrations = [{ ...ctx.tax.registrations[0], gstin: '27ABCDE1234F2Z6' }]
  expect(issue().number).toBe('TI/2027/000001')
  ctx.tax.rules = [rule({ treatment: 'exempt', gstBps: 0 })]
  expect(issue()).toMatchObject({ number: 'BS/2027/000001', kind: 'supply', totals: { payable: 6000 } })
})

test('SAL-10 · no client totals or stale approvals, and no buyer detail in summary', () => {
  const ctx = fixture()
  const input = draft(ctx, { kind: 'issue', order: wholesale })
  const approval = { ...input, proof: 'f'.repeat(64) }
  expect(billApprovalSchema.safeParse(approval).success).toBe(true)
  expect(billApprovalSchema.safeParse({ ...approval, amount: 42 }).success).toBe(false)
  approve(ctx, input.change)
  expect(() => previewBilling(ctx, input)).toThrow(/Reload/)
  const rows = JSON.stringify(billingRows(ctx.entries))
  expect(rows).not.toContain(wholesale.buyer!.gstin)
  expect(rows).not.toContain(wholesale.buyer!.name)
})

test('SAL-03 · separately priced goods and service use their own activities and approved rules', () => {
  const ctx = fixture()
  const retailRule = rule({ activity: 'retail', gstBps: 1800 })
  ctx.tax.rules.push(retailRule)
  const goods = { ...wholesale.lines[0], activity: 'retail' as const, place: 'handover' as const, placeState: '27' }
  const order = { ...retail, lines: [...retail.lines, goods] }
  const { document } = approve(ctx, { kind: 'issue', order })
  expect(document?.result.lines.map(line => line.rule.rule.code)).toEqual(['996331', '1905'])
  expect(document?.totals.payable).toBe(12000 + 7080)
})

test('SAL-02 · when mapped, only the selling outlet can issue a document', () => {
  const ctx = fixture()
  ctx.outletId = randomUUID()
  expect(() => approve(ctx, { kind: 'issue', order: retail })).toThrow(/outlet/)
})
