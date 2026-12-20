import { expect, test } from 'vitest'
import { changeCredit, initialCredit, type CreditReview, type CreditState } from './index'

const components = { cgst: 9_000, sgst: 9_000, utgst: 0, igst: 0, cess: 0 }
const start = initialCredit(18_000, components)
const support = { evidence: 'Period check 32', reason: 'Verified against purchase register' }
const full: CreditReview = {
  action: 'reviewITC', reviewer: 'Practice reviewer', due: '2026-12-01', ...support,
  use: 'eligible', eligible: 18_000, statement: 'matched', ims: 'accepted',
}
const mixed = { ...full, use: 'shared', eligible: 10_800 } as const
const blocked = { ...full, use: 'blocked', eligible: 0 } as const
const pending = { ...blocked, use: 'pending', statement: 'missing', ims: 'pending' } as const
const claim = { action: 'claimITC', ...support, amount: 5_000 } as const
const reverse = { ...claim, action: 'reverseITC', amount: 1_000 } as const
const reclaim = { ...claim, action: 'reclaimITC', amount: 700 } as const

function summary(state: CreditState) {
  return {
    payable: 100_000 + state.tax, cost: 100_000 + state.blocked,
    recovered: state.eligible + state.claimed, pending: state.pending, claimed: state.claimed,
  }
}

test('AP-08 · invoice due stays ₹1,180 for full, shared, blocked and pending input without an automatic claim', () => {
  const cases = [
    [full, 100_000, 18_000, 0], [mixed, 107_200, 10_800, 0], [blocked, 118_000, 0, 0], [pending, 100_000, 0, 18_000],
  ] as const
  for (const [review, cost, recovered, open] of cases) {
    const result = changeCredit(start, review)
    expect(summary(result)).toEqual({ payable: 118_000, cost, recovered, pending: open, claimed: 0 })
    expect(changeCredit(result, review)).toEqual(result)
  }
  expect(start.pending).toBe(18_000)
  expect(changeCredit(start, mixed).breakdown?.eligible).toMatchObject({ cgst: 5_400, sgst: 5_400 })
})

test('AP-08 · replace a review before claim without losing original evidence or guessing legacy tax heads', () => {
  const a = changeCredit(start, pending)
  const b = changeCredit(a, mixed)
  expect(changeCredit(b, full)).toEqual(changeCredit(start, full))
  expect(a.review).toEqual(pending)
  expect(b.review).toEqual(mixed)
  const unknown = initialCredit(18_000)
  expect(changeCredit(unknown, blocked).components).toBeUndefined()
  expect(() => changeCredit(unknown, mixed)).toThrow(/components/)
  expect(() => changeCredit(initialCredit(0), pending)).toThrow(/no input tax/)
})

test('AP-08 · require clear support for every determination and explicit reconciled use for positive credit', () => {
  const errors: Partial<CreditReview>[] = [
    { statement: 'missing' }, { statement: 'mismatch' }, { statement: 'na' },
    { ims: 'pending' }, { ims: 'rejected' }, { ims: 'na' }, { reviewer: '' }, { due: '2026-02-30' },
    { evidence: '  ' }, { reason: '-' }, { use: 'blocked' }, { use: 'pending' }, { eligible: 17_999 },
    { use: 'shared', eligible: 0 }, { use: 'shared' }, { use: 'shared', eligible: 20_001 },
    { use: 'shared', eligible: 1.2 }, { use: 'shared', eligible: -1 },
  ]
  for (const invalid of errors) {
    expect(() => changeCredit(start, { ...full, ...invalid })).toThrow(RangeError)
  }
})

test('AP-09 · claim, reverse and reclaim require evidence and use disjoint amounts', () => {
  const eligible = changeCredit(start, mixed)
  const claimed = changeCredit(eligible, claim)
  const reversed = changeCredit(claimed, reverse)
  const final = changeCredit(reversed, reclaim)
  expect(claimed).toMatchObject({ pending: 0, claimed: 5_000, reversed: 0, eligible: 5_800, blocked: 7_200 })
  expect(reversed).toMatchObject({ claimed: 4_000, reversed: 1_000 })
  expect(final).toMatchObject({ claimed: 4_700, reversed: 300, eligible: 5_800, review: mixed })
  expect(final.breakdown?.claimed).toMatchObject({ cgst: 2_350, sgst: 2_350 })
  expect(changeCredit(reversed, reclaim)).toEqual(final)
  expect(() => changeCredit(claimed, full)).toThrow(/already exists/)
  expect(() => changeCredit(final, reclaim)).toThrow(/exceeds reversed/)
  expect(() => changeCredit(reversed, { ...reverse, amount: 4_001 })).toThrow(/exceeds claimed/)
  expect(() => changeCredit(eligible, { ...claim, amount: 10_801 })).toThrow(/exceeds eligible/)
  expect(() => changeCredit(final, { ...reverse, reason: '' })).toThrow(RangeError)
  expect(() => changeCredit(reversed, { ...reclaim, evidence: ' ' })).toThrow(RangeError)
})

test('AP-09 · a match alone or a historical reversal cannot be used as fresh eligibility', () => {
  for (const state of [start, changeCredit(start, { ...pending, statement: 'matched' }), changeCredit(start, blocked)]) {
    expect(() => changeCredit(state, claim)).toThrow(RangeError)
  }
  const claimed = changeCredit(changeCredit(start, full), { ...claim, amount: 18_000 })
  const reversed = changeCredit(claimed, { ...reverse, amount: 18_000 })
  expect(() => changeCredit(reversed, full)).toThrow(/already exists/)
  expect(() => changeCredit(reversed, claim)).toThrow(/exceeds eligible/)
  expect(() => changeCredit(reversed, { ...reclaim, amount: 0 })).toThrow(RangeError)
  expect(() => changeCredit(reversed, { ...reclaim, amount: 18_001 })).toThrow(RangeError)
  expect(changeCredit(reversed, { ...reclaim, amount: 18_000 })).toEqual(claimed)
})
