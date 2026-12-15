import { expect, test } from 'vitest'
import { allocate } from './stockAllocation'

const productId = 'bread'
const items = (quantity: number) => [{ productId, quantity }]
const allocation = (batch: number, quantity: number) => ({ productId, batch, quantity })
const batch = (number: number, outlet: number) => ({ productId, number, bakery: 0, outlet, expiry: '2026-12-15' })

test('an unavailable reservation cannot be replaced by adding more units or scanning another batch', () => {
  const prior = [allocation(1, 1)]
  const available = [batch(1, 0), batch(2, 3)]
  expect(() => allocate(items(2), available, prior)).toThrow('expired or is unavailable')
  expect(() => allocate(items(2), available, prior, 2)).toThrow('expired or is unavailable')
  expect(() => allocate(items(1), [], prior)).toThrow('expired or is unavailable')
  expect(allocate([], available, prior)).toEqual([])
})

test('reducing a mixed line retains only quantities from previously picked eligible batches', () => {
  const prior = [allocation(1, 2), allocation(2, 1)]
  const available = [batch(1, 0), batch(2, 3), batch(3, 4)]
  expect(() => allocate(items(2), available, prior)).toThrow('expired or is unavailable')
  expect(allocate(items(1), available, prior)).toEqual([allocation(2, 1)])
})

test('new units use earliest expiry or the explicit scan while retaining earlier picks', () => {
  const prior = [allocation(2, 1)]
  const available = [batch(1, 1), batch(2, 2), batch(3, 1)]
  expect(allocate(items(2), available, prior)).toEqual([allocation(2, 1), allocation(1, 1)])
  expect(allocate(items(2), available, prior, 3)).toEqual([allocation(2, 1), allocation(3, 1)])
  expect(allocate(items(2), available, prior, 2)).toEqual([allocation(2, 2)])
  expect(prior).toEqual([allocation(2, 1)])
})
