import { expect, it } from 'vitest'
import { applicableSpec, formatQuantity, fromLegacy, parseQuantity, supplyPick, supplyTotals, toLegacy } from './quantities'
import { supplySchema, type SupplyEntry, type SupplySpec } from './types'

const spec: SupplySpec = {
  action: 'spec', code: 'F01', effective: '2026-12-01', grade: 'Fine', condition: 'Dry',
  recoveryBps: 9000, allowanceBps: 500, pack: 50000, reserve: 2000, packPrice: 505,
}
const siteId = 'ece5b2dd-2e12-4432-bd4e-d2ee8c690e5a'
const row: SupplyEntry = { siteId, actor: 'owner', at: spec.effective, operationId: siteId, revision: 1, change: spec }

it('round-trips measured milligrams through the existing gram interface', () => {
  for (const [text, mg] of [['0.5 g', 500], ['0.001', 1], ['1.000001kg', 1000001], ['0 mg', 0]] as const) {
    expect(parseQuantity(text, 'ingredient')).toBe(mg)
    expect(parseQuantity(formatQuantity(mg, 'ingredient'), 'ingredient')).toBe(mg)
    expect(fromLegacy(toLegacy(mg, 'ingredient'), 'ingredient')).toBe(mg)
  }
  for (const input of ['1.2345g', '1.5 mg', '1e3', '-1g', '1 ml', '2 units', '100001kg']) {
    expect(parseQuantity(input, 'ingredient')).toBeUndefined()
  }
})

it('keeps packs in whole units and refuses mass', () => {
  expect(parseQuantity('1 unit', 'packaging')).toBe(1)
  expect(formatQuantity(2, 'packaging')).toBe('2 units')
  expect(parseQuantity('0.5', 'packaging')).toBeUndefined()
  expect(parseQuantity('1g', 'packaging')).toBeUndefined()
})

it('rounds each need upward and buys only the shortfall in whole packs', () => {
  const result = { gross: 123334, allowance: 6167, required: 131501, packs: 3, buy: 150000, cost: 1515 }
  expect(supplyPick(spec, 111000)).toEqual(result)
  expect(supplyPick(spec, 111000)).toEqual(result)
  expect(supplyPick(spec, 111000, 81501)).toMatchObject({ packs: 1, cost: 505 })
  expect(supplyPick(spec, 111000, 150000)).toMatchObject({ packs: 0, cost: 0 })
  expect(() => supplyPick({ ...spec, pack: 1, packPrice: 1e12 }, 111000)).toThrow(RangeError)
})

it('resolves the latest effective version for the correct site and material only', () => {
  const today = { ...row, revision: 2, change: { ...spec, effective: '2026-12-20' } }
  const history = [row, today, { ...today, siteId: 'other' }]
  expect(applicableSpec(history, siteId, spec.code, '2026-12-19')).toBe(row)
  expect(applicableSpec(history, siteId, spec.code, '2026-12-20')).toBe(today)
  expect(applicableSpec(history, siteId, 'F02', '2026-12-20')).toBeUndefined()
})

it('validates the reviewed defaults before any conversion', () => {
  const input = { siteId, operationId: siteId, revision: 0, change: spec }
  expect(supplySchema.parse(input)).toEqual(input)
  for (const patch of [{ recoveryBps: 0 }, { pack: 0 }, { substitute: spec.code }, { taxBps: 10001 }]) {
    expect(supplySchema.safeParse({ ...input, change: { ...spec, ...patch } }).success).toBe(false)
  }
})

it('retains paise across lines, freight, discounts and component taxes', () => {
  const line = { receiptId: siteId, quantity: 1, base: 100, discount: 2, freight: 3, cgst: 3, sgst: 3, igst: 0, cess: 1 }
  expect(supplyTotals([line, line])).toEqual({ subtotal: 202, tax: 14, total: 216 })
})
