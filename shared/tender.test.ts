import { expect, test } from 'vitest'
import { sumTender } from './tender'

test('PAY-01A · each confirmed paise is assigned once and older receipts contribute to cash', () => {
  expect(sumTender([])).toEqual({ cash: 0, upi: 0, card: 0 })
  expect(sumTender([
    { total: 30000, tender: { cash: 10000, upi: 20000 } },
    { total: 410, tender: { card: 410 } },
    { total: 12003 },
  ])).toEqual({ cash: 22003, upi: 20000, card: 410 })
})

test.each([
  null, {}, { cash: 29999 }, { cash: 30001 }, { cash: 30000, cheque: 0 },
  { upi: 29999.5, card: 0.5 }, { cash: -1, card: 30001 }, { cash: '30000' },
])('PAY-01A · an invalid allocation %j cannot yield a partial total', tender => {
  expect(sumTender([{ total: 1 }, { total: 30000, tender }])).toBeNull()
})

test('PAY-01A · unsafe combined paise cannot be reported', () => {
  const large = Number.MAX_SAFE_INTEGER
  expect(sumTender([{ total: large, tender: { upi: large } }, { total: 1 }])).toBeNull()
})
