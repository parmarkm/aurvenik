import { expect, test } from 'vitest'
import { taxSum } from '../../modules/tax/index'
import { changeCredit, initialCredit, reduceCredit, type CreditState } from './index'

const evidence = { reason: 'Use apportionment', evidence: 'Sample register' }
const local = { cgst: 50, sgst: 0, utgst: 49, igst: 0, cess: 3 }
const interstate = { cgst: 0, sgst: 0, utgst: 0, igst: 99, cess: 3 }

function exercise(initial: CreditState) {
  const shared = changeCredit(initial, {
    action: 'reviewITC', use: 'shared', eligible: 61, statement: 'matched', ims: 'accepted',
    reviewer: 'Practice', due: '2026-12-01', ...evidence,
  })
  const claim = changeCredit(shared, { action: 'claimITC', amount: 31, ...evidence })
  return changeCredit(claim, { action: 'reverseITC', amount: 15, ...evidence })
}

function assertHeads(state: CreditState, prior: CreditState) {
  const sums = { cgst: 0, sgst: 0, utgst: 0, igst: 0, cess: 0 }
  for (const key of ['pending', 'eligible', 'claimed', 'reversed', 'blocked'] as const) {
    const row = state.breakdown![key]
    expect(taxSum(row)).toBe(state[key])
    for (const head of ['cgst', 'sgst', 'utgst', 'igst', 'cess'] as const) {
      expect(row[head]).toBeLessThanOrEqual(prior.breakdown![key][head])
      sums[head] += row[head]
    }
  }
  expect(sums).toEqual(state.components)
  expect(taxSum(sums)).toBe(state.tax)
}

test('AP-07/09 · every split reconciles the same paise as one credit without increasing any GST head', () => {
  for (const parts of [local, interstate]) {
    const source = exercise(initialCredit(102, parts))
    let current = source
    for (let tax = 101; tax >= 0; tax--) {
      const next = reduceCredit(current, tax)
      expect(next).toEqual(reduceCredit(source, tax))
      expect(reduceCredit(next, tax)).toEqual(next)
      expect(next.review).toEqual(source.review)
      assertHeads(next, current)
      current = next
    }
    expect(source.tax).toBe(102)
    expect(current).toMatchObject({ tax: 0, eligible: 0, blocked: 0, reversed: 0, claimed: 0 })
    expect(() => reduceCredit(current, 1)).toThrow(RangeError)
  }
})

test('AP-07 · an intervening claim rebases later returns and cannot consume returned tax', () => {
  const initial = exercise(initialCredit(102, local))
  const partial = reduceCredit(initial, 50)
  const claim = { action: 'claimITC', amount: partial.eligible, ...evidence } as const
  expect(() => changeCredit(partial, { ...claim, amount: partial.eligible + 1 })).toThrow(RangeError)
  const adjusted = changeCredit(partial, claim)
  const final = reduceCredit(adjusted, 18)
  expect(final.eligible).toBe(0)
  expect(final).toEqual(reduceCredit(reduceCredit(adjusted, 36), 18))
  assertHeads(final, adjusted)
})

test('AP-07 · preserve unclassified inputs and use exact arithmetic above floating-point product precision', () => {
  const initial = initialCredit(Number.MAX_SAFE_INTEGER)
  const less = reduceCredit(initial, 8_000_000_000_001)
  expect(less).toMatchObject({ tax: 8_000_000_000_001, pending: 8_000_000_000_001 })
  expect(less.components).toBeUndefined()
  const large = { ...interstate, igst: 100_000_000_001 }
  expect(reduceCredit(initialCredit(taxSum(large), large), 50_000_000_002).components)
    .toEqual({ ...interstate, igst: 50_000_000_001, cess: 1 })
})

test('AP-08 · reject forged amounts, missing components and incompatible heads', () => {
  for (const amount of [-1, 1.2, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    expect(() => initialCredit(amount)).toThrow(RangeError)
    expect(() => reduceCredit(initialCredit(100), amount)).toThrow(RangeError)
  }
  expect(() => initialCredit(101, local)).toThrow(/components/)
  expect(() => initialCredit(103, { ...local, sgst: 1 })).toThrow(/conflicting/)
  expect(() => initialCredit(103, { ...local, igst: 1 })).toThrow(/conflicting/)
  expect(() => initialCredit(101, { ...interstate, cgst: -1 })).toThrow(RangeError)
  const source = exercise(initialCredit(102, local))
  expect(() => reduceCredit({ ...source, claimed: 1 }, 0)).toThrow(RangeError)
  expect(() => reduceCredit({ ...source, breakdown: undefined }, 0)).toThrow(RangeError)
  expect(() => reduceCredit({ ...source, components: interstate }, 0)).toThrow(RangeError)
})
