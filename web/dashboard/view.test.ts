import { expect, test } from 'vitest'
import { dashboardPrompt, type DashboardBatch } from '../../shared/dashboard'
import { inFilter, searchBatches, stockTotals } from './view'

const today = '2026-12-14'
const bread: DashboardBatch = {
  number: 1, name: 'Sourdough Loaf', productId: 'bread', expiry: today, expired: false,
  planned: 10, produced: 10, sold: 1, bakery: 3, outlet: 4, transit: 2, reserved: 1, requested: 2,
  availableBakery: 3, availableOutlet: 2, pendingWaste: 1, waste: 0,
}
const cake = { ...bread, number: 10, name: 'Pineapple cake', productId: 'cake' }

test('product searches and exact plan codes match the same batch across repeated queries', () => {
  const batches = [bread, cake]
  for (const input of ['sourDOUGH', 'p000001', ' #1 ', 'Plan #0001']) {
    expect(searchBatches(batches, input)).toEqual([bread])
    expect(searchBatches(batches, input)).toEqual([bread])
  }
  expect(searchBatches(batches, 'p')).toEqual([cake])
  expect(searchBatches(batches, 'P000011')).toEqual([])
})

test('local prompts and manual filters select the same matching requests', () => {
  const batches = [bread, cake, { ...bread, number: 22, requested: 0 }]
  const query = dashboardPrompt('Show requests for loaf')!
  const fromPrompt = searchBatches(batches, query.search).filter(row => inFilter(row, query.filter, today))
  const fromSearch = searchBatches(batches, 'Loaf').filter(row => inFilter(row, 'requests', today))
  expect(fromPrompt).toEqual([bread])
  expect(fromSearch).toEqual(fromPrompt)
})

test('only uncompleted batches appear in production and all unsettled transfers remain visible', () => {
  expect(inFilter(bread, 'production', today)).toBe(false)
  expect(inFilter({ ...bread, produced: 0 }, 'production', today)).toBe(true)
  expect(inFilter(bread, 'transit', today)).toBe(true)
  expect(inFilter({ ...bread, transit: 0 }, 'transit', today)).toBe(false)
})

test('expiry alerts include stock expiring today and expired stock, excluding depleted batches', () => {
  expect(inFilter(bread, 'expiry', today)).toBe(true)
  expect(inFilter({ ...bread, expiry: '2026-12-15' }, 'expiry', today)).toBe(false)
  expect(inFilter({ ...bread, expired: true, expiry: '2026-12-13' }, 'expiry', today)).toBe(true)
  expect(inFilter({ ...bread, bakery: 0, outlet: 0, transit: 0 }, 'expiry', today)).toBe(false)
})

test('waste includes pending and approved reports while stock totals use supplied availability', () => {
  const approved = { ...cake, outlet: 3, pendingWaste: 0, waste: 1 }
  expect(inFilter(bread, 'waste', today)).toBe(true)
  expect(inFilter(approved, 'waste', today)).toBe(true)
  expect(inFilter({ ...approved, waste: 0 }, 'waste', today)).toBe(false)
  const expected = { bakery: 6, outlet: 4, transit: 4, reserved: 2 }
  expect(stockTotals([bread, approved])).toEqual(expected)
  expect(stockTotals([bread, approved])).toEqual(expected)
})

test('shortages stay separate from waste and already reduced sellable counts', () => {
  const shortages = { bakery: { pending: 1, missing: 0 }, outlet: { pending: 0, missing: 1 } }
  const batch = { ...bread, shortages, pendingWaste: 0, availableBakery: 2, outlet: 3 }
  expect(inFilter(batch, 'waste', today)).toBe(false)
  expect(stockTotals([batch])).toEqual({ bakery: 2, outlet: 2, transit: 2, reserved: 1 })
})
