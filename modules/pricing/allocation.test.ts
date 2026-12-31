import { expect, test } from 'vitest'
import { allocateSavings } from './allocation'

const items = [{ productId: 'b', original: 3 * 1001 }, { productId: 'a', original: 1003 }, { productId: 'c', original: 5000 }]
const offer = { rateBps: 1300, productIds: ['a', 'b'] }

test('OB-03A-02 · largest remainder, multi-quantity tie, stable display order and one half-up saving', () => {
  const expected = [{ saving: 390, eligible: true }, { saving: 131, eligible: true }, { saving: 0, eligible: false }]
  expect(allocateSavings(items, offer)).toEqual(expected)
  expect(allocateSavings(items.toReversed(), offer)).toEqual(expected.toReversed())
  expect(allocateSavings(items, offer)).toEqual(expected)
  const line = (original: number) => ({ productId: 'a', original })
  const half = { rateBps: 5000, productIds: ['a'] }
  expect(allocateSavings([line(25)], half)[0].saving).toBe(13)
  expect(allocateSavings([line(25)])[0].saving).toBe(0)
  expect(allocateSavings([items[0], line(1004)], offer).map(row => row.saving)).toEqual([390, 131])
})

test('OB-03A-02 · each allocation sums to the eligible saving across amounts, quantities and fractional rates', () => {
  for (const rateBps of [1, 375, 1299, 1300, 5000, 9900]) {
    for (let q = 1; q <= 99; q++) {
      const basket = items.map(item => ({ ...item, original: item.original * q }))
      const shares = allocateSavings(basket, { ...offer, rateBps })
      const expected = Math.floor((4006 * q * rateBps + 5000) / 10000)
      expect(shares[0].saving + shares[1].saving).toBe(expected)
      expect(shares[2].saving).toBe(0)
    }
  }
})

test('OB-03A-03 · invalid grants or zero-value lines fail closed', () => {
  for (const rateBps of [0, -1, 1.2, 10000]) expect(() => allocateSavings(items, { ...offer, rateBps })).toThrow()
  for (const productIds of [[], ['a', 'a'], ['unknown']]) {
    expect(() => allocateSavings(items, { ...offer, productIds })).toThrow()
  }
  expect(() => allocateSavings([items[0], items[0]])).toThrow()
  expect(() => allocateSavings([{ productId: 'a', original: 1 }], { productIds: ['a'], rateBps: 9000 })).toThrow()
})
