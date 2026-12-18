import { expect, test } from 'vitest'
import type { InventoryReview, InventoryView } from '../inventory'
import type { MaterialBill } from '../materialBills'
import { projectStock, usableLots } from './projection'

const today = '2028-02-28'
const tomorrow = '2028-02-29'
const after = '2028-03-01'
const base = { today, available: 0, lots: [], arrivals: [], daily: [0, 0, 0] }
const arrival = (day: string, quantity: number) => ({ day, quantity })
const lot = (expiry: string, quantity: number) => ({ expiry, quantity })

test('consume early expiry lots first, including on their last day, and preserve unknown shelf life', () => {
  const input = {
    ...base, available: 20, daily: [3, 6, 2], shelfLifeDays: 1,
    lots: [lot(after, 5), lot(today, 4), lot(tomorrow, 5), lot(today, 1)],
  }
  const before = structuredClone(input)
  const projected = projectStock(input)
  expect(projected).toEqual({
    days: [
      { day: today, demand: 3, unmet: 0, closing: 15, expired: 2 },
      { day: tomorrow, demand: 6, unmet: 0, closing: 9, expired: 0 },
      { day: after, demand: 2, unmet: 0, closing: 5, expired: 2 },
    ],
    losses: [lot(today, 2), lot(after, 2)],
  })
  expect(projectStock(input)).toEqual(projected)
  expect(input).toEqual(before)
})

test('zero closing stock can precede unmet demand, which never reduces a later delivery', () => {
  const projected = projectStock({
    ...base, available: 2, daily: [2, 4, 1], arrivals: [arrival(after, 2), arrival(after, 4)],
  })
  expect(projected.firstEmpty).toBe(today)
  expect(projected.firstShortage).toBe(tomorrow)
  expect(projected.days.map(row => row.unmet)).toEqual([0, 4, 0])
  expect(projected.days.map(row => row.closing)).toEqual([0, 0, 5])
  expect(projected.losses).toEqual([])
})

test('an incoming short-lived lot is consumed before long-lived current stock', () => {
  const result = projectStock({
    ...base, available: 8, lots: [lot(after, 8)], arrivals: [arrival(tomorrow, 6)],
    daily: [2, 3, 6], shelfLifeDays: 1,
  })
  expect(result.losses).toEqual([lot(tomorrow, 3)])
  expect(result.days.map(row => row.closing)).toEqual([6, 6, 0])
  expect(result.firstShortage).toBeUndefined()
})

test('only arrivals due within the horizon count, shelf life includes delivery day', () => {
  const result = projectStock({
    ...base, shelfLifeDays: 2, daily: [0, 1, 2],
    arrivals: [arrival('2028-02-27', 60), arrival(today, 4), arrival(after, 5), arrival('2028-03-02', 80)],
  })
  expect(result.days.map(row => row.closing)).toEqual([4, 0, 3])
  expect(result.losses).toEqual([lot(tomorrow, 3)])
})

test('an opening shortage counts exactly once, including with zero demand', () => {
  const result = projectStock({ ...base, available: -6, arrivals: [arrival(today, 2), arrival(tomorrow, 4)] })
  expect(result.days.map(row => row.unmet)).toEqual([4, 0, 0])
  expect(result.days.map(row => row.closing)).toEqual([0, 4, 4])
  expect(result.firstShortage).toBe(today)
  const paid = projectStock({ ...base, available: -2, arrivals: [arrival(today, 5)], daily: [3, 1] })
  expect(paid.firstShortage).toBe(tomorrow)
  expect(paid.firstEmpty).toBe(today)
})

test('an empty horizon does not consume stock or claim a shortage', () => {
  expect(projectStock({ ...base, available: -9, daily: [] })).toEqual({ days: [], losses: [] })
})

test('fractional forecast rates produce no phantom stock, expiry or shortage', () => {
  for (const [available, daily] of [[1, 1 / 3], [0.3, 0.1], [100_000_000, 100_000_000 / 3]] as const) {
    const result = projectStock({ ...base, available, lots: [lot(after, available)], daily: [daily, daily, daily] })
    expect(result.losses).toEqual([])
    expect(result.firstEmpty).toBe(after)
    expect(result.firstShortage).toBeUndefined()
  }
})

test('the projection cannot spend more than usable quantity, even with overlapping holds', () => {
  const result = projectStock({
    ...base, available: 5, lots: [lot(after, 3), lot(today, 4)], daily: [1, 2, 0],
  })
  expect(result.losses).toEqual([lot(today, 3)])
  expect(result.days.map(row => row.unmet)).toEqual([0, 1, 0])
})

function review(receiptId: string, quantity: number, status: InventoryReview['status']): InventoryReview {
  return {
    operationId: receiptId, action: 'dispose', name: 'Flour', kind: 'ingredient', expected: 10, quantity, status,
    reason: 'Damaged', at: today, actor: 'baker', heldPicks: [{ receiptId, quantity }],
  }
}

function bill(): MaterialBill {
  const ids = ['held', 'approved', 'expired', 'spent', 'untracked', 'undated', 'rejected']
  const lines = ids.map(receiptId => ({
    receiptId, code: 'ING-1', name: 'Flour', kind: 'ingredient' as const, quantity: 10,
    expiry: receiptId === 'undated' ? undefined : tomorrow, amount: 1000, tax: 0,
  }))
  return {
    lines, supplier: 'Mill', invoiceDate: today, invoiceNumber: 'A', receivedAt: today, receivedBy: 'baker',
    operationId: 'bill', subtotal: 7000, total: 7000, tax: 0,
  }
}

test('remaining billed quantities exclude only unposted holds and unusable or undated lots', () => {
  const invoice = bill()
  const view: InventoryView = {
    balances: [], movements: [], revision: '1',
    reviews: [review('held', 2, 'pending'), review('approved', 1, 'approved'), review('rejected', 5, 'rejected')],
    lots: invoice.lines.filter(row => row.receiptId !== 'untracked').map(({ receiptId }) => ({
      receiptId, remaining: receiptId === 'spent' ? 0 : 6, expired: receiptId === 'expired',
    })),
  }
  expect(usableLots(view, [invoice])).toEqual(new Map([['ING-1', [lot(tomorrow, 4), lot(tomorrow, 6), lot(tomorrow, 6)]]]))
  expect(usableLots({ ...view, lots: undefined }, [invoice])).toEqual(new Map())
})
