import type { MaterialKind } from '../inventory'
import type { MatchLine, SupplyEntry, SupplySpec } from './types'

const maximum = 100_000_000_000

export function parseQuantity(text: string, kind: MaterialKind) {
  const parts = /^(\d{1,12})(?:\.(\d{1,6}))?\s*(mg|g|kg|pcs|pieces?|units?)?$/i.exec(text.trim())
  if (!parts) return
  const [, whole, fraction = '', suffix] = parts
  const unit = suffix?.toLowerCase()
  if (kind === 'packaging') {
    if (fraction || (unit && unit.endsWith('g'))) return
    return Number(whole) <= 100_000_000 ? Number(whole) : undefined
  }
  const places = unit === 'kg' ? 6 : unit === 'mg' ? 0 : !unit || unit === 'g' ? 3 : -1
  if (fraction.length > places) return
  const value = Number(whole + fraction.padEnd(places, '0'))
  if (value <= maximum) return value
}

export function fromLegacy(quantity: number, kind: MaterialKind) {
  return kind === 'ingredient' ? Math.round(quantity * 1000) : quantity
}

export function toLegacy(quantity: number, kind: MaterialKind) {
  return kind === 'ingredient' ? quantity / 1000 : quantity
}

export function formatQuantity(value: number, kind: MaterialKind) {
  if (kind === 'packaging') return value + (value === 1 ? ' unit' : ' units')
  return value > 0 && value < 1000 ? value + ' mg' : value / 1000 + ' g'
}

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
