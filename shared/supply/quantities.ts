import type { MatchLine, SupplyEntry, SupplySpec } from './types'

export { parseQuantity, fromLegacy, toLegacy, formatQuantity } from '../materialQuantity'

function ceiling(quantity: number, multiplier: number, divisor: number) {
  const denominator = BigInt(divisor)
  return Number((BigInt(quantity) * BigInt(multiplier) + denominator - 1n) / denominator)
}

export function supplyPick(spec: SupplySpec, prepared: number, available = 0) {
  const gross = ceiling(prepared, 10000, spec.recoveryBps)
  const allowance = ceiling(gross, spec.allowanceBps, 10000)
  const required = gross + allowance + spec.reserve
  const packs = ceiling(Math.max(0, required - available), 1, spec.pack)
  const buy = packs * spec.pack
  if (spec.packPrice === undefined) return { gross, allowance, required, packs, buy }
  const cost = packs * spec.packPrice
  if (!Number.isSafeInteger(cost)) throw new RangeError('Estimated cost exceeds the supported range.')
  return { gross, allowance, required, packs, buy, cost }
}

export function applicableSpec(entries: SupplyEntry[], siteId: string, code: string, date: string) {
  let result: SupplyEntry | undefined
  let effective = ''
  for (const row of entries) {
    const spec = row.change
    if (row.siteId !== siteId || spec.action !== 'spec' || spec.code !== code) continue
    if (spec.effective <= date && spec.effective >= effective) {
      effective = spec.effective
      result = row
    }
  }
  return result
}

export function supplyTotals(lines: MatchLine[]) {
  const subtotal = lines.reduce((n, l) => n + l.base - l.discount + l.freight, 0)
  const tax = lines.reduce((n, l) => n + l.cgst + l.sgst + l.igst + l.cess, 0)
  return { subtotal, tax, total: subtotal + tax }
}
