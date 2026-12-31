import { expect, test } from 'vitest'
import { quoteBenefit } from './index'

const scope = 'a'.repeat(64)
const offer = {
  scope, policy: 'R02', policyRevision: 2, walletRevision: 5, rateBps: 1750,
  expiresAt: 500, remaining: 20000, increases: ['coffee'],
}
const line = (original: number, productId = 'coffee') => ({ productId, original })

test.each([
  [18000, 18000, 1750, 20000, 1800, 1350, 14850],
  [18000, 18000, 1750, 500, 1800, 500, 15700],
  [18000, 12000, 1750, 20000, 1800, 900, 15300],
  [1005, 1005, 2000, 20000, 101, 101, 803],
  [200000, 200000, 1750, 20000, 20000, 15000, 165000],
  [200000, 200000, 2000, 0, 20000, 0, 180000],
  [500000, 500000, 2000, 20000, 50000, 20000, 430000],
  [200000, 200000, 1050, 20000, 20000, 1000, 179000],
])('OB-03C-01 · R02 P=%i E=%i bps=%i remaining=%i', (gross, eligible, rateBps, remaining, lifetime, extra, net) => {
  const lines = [line(eligible)]
  if (gross > eligible) lines.push(line(gross - eligible, 'bread'))
  const read = () => quoteBenefit(lines, { ...offer, rateBps, remaining }, scope, 1)
  const quote = read()
  expect(read()).toEqual(quote)
  expect(quote).toMatchObject({ lifetime, extra })
  expect(quote.allocation.reduce((amount, row) => amount - row.saving, gross)).toBe(net)
  if (gross > eligible) expect(quote.allocation[1]).toEqual({ saving: 600, eligible: false })
})

test('OB-03C-01 · both pools break ties in stable SKU order regardless of input order', () => {
  const lines = [line(105, 'z'), line(105, 'a')]
  const both = { ...offer, rateBps: 2000, increases: ['a', 'z'] }
  const forward = quoteBenefit(lines, both, scope, 1)
  expect(forward.allocation.map(row => row.saving)).toEqual([20, 22])
  expect(quoteBenefit([...lines].reverse(), both, scope, 1).allocation.reverse()).toEqual(forward.allocation)
  const clipped = quoteBenefit(lines, { ...both, remaining: 1 }, scope, 1)
  expect(clipped.allocation.map(row => row.saving)).toEqual([10, 12])
  const base = quoteBenefit(lines, { ...both, increases: [] }, scope, 1)
  expect(base).toMatchObject({ lifetime: 21, potential: 0, extra: 0 })
})

test('OB-03C-01 · reject fractional or unsafe amounts, stale evidence and unsupported policies', () => {
  for (const invalid of [[], [line(0)], [line(0.5)], [line(Number.MAX_SAFE_INTEGER + 1)], [line(5), line(5)]]) {
    expect(() => quoteBenefit(invalid, offer, scope, 1)).toThrow(RangeError)
  }
  for (const change of [
    { policy: 'R01' }, { rateBps: 1600 }, { remaining: -1 }, { remaining: 20001 }, { remaining: 1.1 },
    { increases: ['other'] }, { increases: ['coffee', 'coffee'] }, { scope: 'b'.repeat(64) },
    { expiresAt: 1 }, { policyRevision: 0 }, { walletRevision: 0 }, { stacked: true },
  ]) expect(() => quoteBenefit([line(12000)], { ...offer, ...change }, scope, 1)).toThrow(RangeError)
})

test('OB-03C-01 · reject a double remainder that would over-discount a one-paisa line', () => {
  const increases = ['a', 'b', 'c', 'd', 'e']
  const lines = increases.map(id => line(1, id))
  expect(() => quoteBenefit(lines, { ...offer, increases, rateBps: 2000 }, scope, 1)).toThrow(RangeError)
})
