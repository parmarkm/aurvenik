import { expect, test } from 'vitest'
import { approve, draft, fixture, policy, retail, rule, wholesale } from '../../tests/billing-domain'
import { billingRows, previewBilling } from './index'

const preorder = { kind: 'preorder' as const, order: wholesale, readyAt: '2026-12-21T06:30:00.000Z' }
const detail = { line: 1, reason: 'Agreed price correction', amount: 1000 }

test('SAL-06 · credit sale, debit and credit net to one revised amount due', () => {
  const ctx = fixture()
  const { id: original } = approve(ctx, { kind: 'issue', order: wholesale })
  approve(ctx, { kind: 'debit', original, ...detail })
  approve(ctx, { kind: 'credit', original, ...detail, amount: 2000 })
  const rows = billingRows(ctx.entries)
  expect(rows[1]).toMatchObject({ outstanding: 5250, amount: 6300 })
  expect(rows[2]).toMatchObject({ number: 'DN/2026/000001', amount: 1050 })
  expect(rows[3]).toMatchObject({ number: 'CN/2026/000001', amount: 2100 })
  expect(rows.filter(row => row.outstanding !== undefined)).toHaveLength(1)
})

test('SAL-07 · booking preserves terms but has no document, no tax and no journal', () => {
  const ctx = fixture()
  const preview = previewBilling(ctx, draft(ctx, preorder))
  expect(preview).toEqual({ terms: policy.terms, order: wholesale })
  expect(() => approve(ctx, { ...preorder, order: retail })).toThrow(/buyer/)
  expect(() => approve(ctx, { ...preorder, readyAt: ctx.now })).toThrow(/future/)
  expect(() => approve(ctx, { ...preorder, order: { ...wholesale, receipt: 1 } })).toThrow(/receipt/)
})

test('SAL-08 · remit on the original terms after current price and tax review, allow one outcome', () => {
  const ctx = fixture()
  const { id: original } = approve(ctx, preorder)
  expect(billingRows(ctx.entries)[1]).toMatchObject({ open: true, readyAt: preorder.readyAt })
  approve(ctx, { kind: 'setup', policy: { ...policy, terms: { days: 0, advance: 'none' } } })
  ctx.menu.products[1].price = 7000
  ctx.tax.rules = [rule({ gstBps: 1000 })]
  const fulfil = { kind: 'fulfil' as const, original }
  const reviewed = approve(ctx, fulfil)
  expect(reviewed.terms).toEqual(policy.terms)
  expect(reviewed.document?.totals.payable).toBe(7700)
  expect(reviewed.document?.due).toBe('2027-01-04')
  expect(billingRows(ctx.entries)[1].open).toBe(false)
  expect(() => approve(ctx, fulfil)).toThrow(/closed/)
  expect(() => approve(ctx, { kind: 'cancel', reason: 'Duplicate', original })).toThrow(/closed/)
})

test('SAL-08 · a cancelled booking cannot issue even after a price or policy change', () => {
  const ctx = fixture()
  const { id: original } = approve(ctx, preorder)
  const cancelled = approve(ctx, { kind: 'cancel', reason: 'Cancelled at counter', original })
  expect(cancelled.document).toBeUndefined()
  expect(() => approve(ctx, { kind: 'fulfil', original })).toThrow(/closed/)
})

test('SAL-09 · splitting a credit uses exactly the original tax despite a rule change', () => {
  const ctx = fixture()
  const { id: original, document } = approve(ctx, { kind: 'issue', order: retail })
  ctx.tax.rules = []
  const change = { kind: 'credit' as const, original, ...detail }
  const amounts = [1, 1350, document!.totals.base - 1351]
  const notes = amounts.map(amount => approve(ctx, { ...change, amount }).document!)
  const total = notes.reduce((sum, row) => sum + row.totals.payable, 0)
  expect(total).toBe(document!.totals.payable)
  for (const part of ['cgst', 'sgst'] as const) {
    expect(notes.reduce((sum, row) => sum + row.totals.tax[part], 0)).toBe(document!.totals.tax[part])
  }
  expect(notes[1]).toMatchObject({ original: document!.number, originalDate: ctx.today, sourceLine: 1 })
  const refunds = billingRows(ctx.entries).reduce((sum, row) => sum + (row.refund ?? 0), 0)
  expect(refunds).toBe(total)
  expect(() => approve(ctx, { ...change, amount: 1 })).toThrow(/exceed/)
  expect(() => approve(ctx, { ...change, kind: 'debit' })).toThrow(/named credit/)
})

test('SAL-09 · split debit notes use original tax and cess. Repeated corrections must target the source', () => {
  const ctx = fixture()
  ctx.tax.rules = [rule({ gstBps: 1000, cessBps: 1000 })]
  const { id: original, document } = approve(ctx, { kind: 'issue', order: wholesale })
  ctx.tax.rules = [rule({ gstBps: 500 })]
  const input = { kind: 'debit' as const, original, ...detail }
  const first = approve(ctx, { ...input, amount: 4 })
  const second = approve(ctx, { ...input, amount: 5996 })
  expect(first.document!.totals.payable + second.document!.totals.payable).toBe(document!.totals.payable)
  expect(() => approve(ctx, { ...input, original: first.id })).toThrow(/invoice/)
  expect(() => approve(ctx, { ...input, line: 2 })).toThrow(/line/)
})

test('SAL-09 · one more debit cannot silently round the outstanding balance', () => {
  const ctx = fixture()
  ctx.tax.rules.push(rule({ item: 'Coffee' }))
  const lines = [...wholesale.lines, { ...wholesale.lines[0], productId: 'coffee' }]
  const { id: original } = approve(ctx, { kind: 'issue', order: { ...wholesale, lines } })
  const debit = { kind: 'debit' as const, original, ...detail, amount: 200_000_000_000_000 }
  for (let i = 0; i < 42; i++) approve(ctx, debit)
  expect(() => approve(ctx, { ...debit, line: 2 })).toThrow(/receivable exceeds/)
})
