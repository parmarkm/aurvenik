import { expect, test } from 'vitest'
import { documentTotals, lineAmounts, taxSum, type Levy } from './index'

// Synthetic practice rates only.
const standard = {
  amount: 10_000, discount: 0, inclusive: false, gstBps: 500, cessBps: 0, reverse: false, levy: 'sgst',
} as const
const zero = { cgst: 0, sgst: 0, utgst: 0, igst: 0, cess: 0 }

test('GST-002 ₹105 inclusive and ₹100 exclusive reach the same ₹5 tax, after the line discount', () => {
  const expected = { base: 10_000, tax: { ...zero, cgst: 250, sgst: 250 }, supplier: 10_500, recipient: 0 }
  expect(lineAmounts(standard)).toEqual(expected)
  expect(lineAmounts({ ...standard, inclusive: true, amount: 10_500 })).toEqual(expected)
  expect(lineAmounts({ ...standard, amount: 12_000, discount: 2_000 })).toEqual(expected)
  expect(lineAmounts({ ...standard, inclusive: true, amount: 12_000, discount: 1_500 })).toEqual(expected)
  expect(lineAmounts({ ...standard, discount: 10_000 })).toEqual({ base: 0, tax: zero, supplier: 0, recipient: 0 })
})

test('the half-paisa boundary rounds once, routing any odd paisa of local GST to CGST', () => {
  expect(lineAmounts({ ...standard, amount: 9 }).tax).toEqual(zero)
  expect(lineAmounts({ ...standard, amount: 10 }).tax).toEqual({ ...zero, cgst: 1 })
  expect(lineAmounts({ ...standard, amount: 10_010, levy: 'utgst' }).tax).toEqual({ ...zero, cgst: 251, utgst: 250 })
  expect(lineAmounts({ ...standard, amount: 10_010, levy: 'igst' }).tax).toEqual({ ...zero, igst: 501 })
})

test('ad valorem cess has its own allocation and is included in the extraction denominator', () => {
  const price = { ...standard, levy: 'igst' as const, gstBps: 1_800, cessBps: 200 }
  const result = { base: 10_000, tax: { ...zero, igst: 1_800, cess: 200 }, supplier: 12_000, recipient: 0 }
  expect(lineAmounts(price)).toEqual(result)
  expect(lineAmounts({ ...price, inclusive: true, amount: 12_000 })).toEqual(result)
  expect(lineAmounts({ ...price, amount: 25 }).tax).toEqual({ ...zero, igst: 5 })
  expect(lineAmounts({ ...price, gstBps: 0 }).tax).toEqual({ ...zero, cess: 200 })
})

test('forward, reverse and zero-rate lines reconcile separately without changing inputs', () => {
  const reverse = lineAmounts({ ...standard, levy: 'igst', reverse: true, amount: 1_700, gstBps: 1_000, cessBps: 200 })
  expect(reverse).toEqual({ base: 1_700, tax: { ...zero, igst: 170, cess: 34 }, supplier: 1_700, recipient: 204 })
  const rows = [lineAmounts(standard), reverse, lineAmounts({ ...standard, gstBps: 0, amount: 3_000 })]
  const original = structuredClone(rows)
  const expected = {
    base: 14_700, tax: { ...zero, cgst: 250, sgst: 250, igst: 170, cess: 34 },
    supplier: 15_200, recipient: 204, rounding: 0, payable: 15_200,
  }
  expect(documentTotals(rows, false)).toEqual(expected)
  expect(documentTotals(rows, false)).toEqual(expected)
  expect(taxSum(expected.tax)).toBe(704)
  expect(rows).toEqual(original)
})

test.each([[24, 1_049, 1_000, -49], [25, 1_050, 1_100, 50]])(
  'optional rounding applies to the document after summing lines ending in %i paise', (tail, supplier, payable, rounding) => {
    const lines = [525, 500 + tail].map(amount => lineAmounts({ ...standard, gstBps: 0, amount }))
    expect(documentTotals(lines, false)).toMatchObject({ supplier, rounding: 0, payable: supplier })
    expect(documentTotals(lines, true)).toMatchObject({ supplier, rounding, payable })
  },
)

test('integer paise stay exact even when intermediate multiplication exceeds the safe integer range', () => {
  const amount = Number.MAX_SAFE_INTEGER
  const line = lineAmounts({ ...standard, inclusive: true, levy: 'igst', amount })
  expect(line).toEqual({ base: 8_578_285_004_515_230, tax: { ...zero, igst: 428_914_250_225_761 }, supplier: amount, recipient: 0 })
  expect(() => lineAmounts({ ...standard, amount })).toThrow(RangeError)
  expect(() => taxSum({ ...zero, igst: amount, cess: 1 })).toThrow(RangeError)
  expect(() => documentTotals([line], true)).toThrow(RangeError)
  expect(() => documentTotals([line, lineAmounts(standard)], false)).toThrow(RangeError)
})

test('an incomplete document or inconsistent charge cannot create totals', () => {
  const line = lineAmounts(standard)
  expect(() => documentTotals([], true)).toThrow(RangeError)
  expect(() => documentTotals([{ ...line, supplier: 10_000 }], false)).toThrow(RangeError)
  expect(() => documentTotals([{ ...line, recipient: 500 }], false)).toThrow(RangeError)
  expect(() => documentTotals([{ ...line, tax: { ...line.tax, cgst: -1 } }], true)).toThrow(RangeError)
})

test.each([
  { amount: 0 }, { amount: Number.MAX_SAFE_INTEGER + 1 }, { amount: 0.5 },
  { discount: -1 }, { discount: 10_001 }, { gstBps: NaN }, { gstBps: -1 },
  { cessBps: Infinity }, { cessBps: 1.5 }, { levy: 'unknown' as Levy }, { reverse: true, inclusive: true },
])('rejects invalid line %j', change => {
  expect(() => lineAmounts({ ...standard, ...change })).toThrow(RangeError)
})
