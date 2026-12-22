import { expect, test } from 'vitest'
import { nextCounterNumber } from './series'

const gstin = '27ABCDE1234F1Z5'
const base = { revision: 1, gstin }
const date = '2027-03-31'

test('POS-03 · first fiscal issue on either side of 1 April, with independent supply numbering', () => {
  const invoice = { date, number: 'TI/2026/000056' }
  const state = { ...base, invoice }
  expect(nextCounterNumber(state, gstin, 'invoice', date)).toBe('TI/2026/000057')
  expect(nextCounterNumber(state, gstin, 'supply', date)).toBe('BS/2026/000001')
  expect(nextCounterNumber(base, gstin, 'invoice', '2027-04-01')).toBe('TI/2027/000001')
  expect(() => nextCounterNumber(state, gstin, 'invoice', '2027-04-01')).toThrow(/previous fiscal number/)
})

test('POS-04 · a stale registration, backward date or exhausted series cannot generate a number', () => {
  const invoice = { date, number: 'TI/2026/999999' }
  const state = { ...base, invoice }
  expect(() => nextCounterNumber(state, 'other', 'invoice', date)).toThrow(/registration/)
  expect(() => nextCounterNumber(state, gstin, 'invoice', '2027-03-30')).toThrow(/billing dates/)
  expect(() => nextCounterNumber(state, gstin, 'invoice', date)).toThrow(/exhausted/)
})
