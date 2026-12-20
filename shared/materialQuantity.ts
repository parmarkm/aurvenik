import type { MaterialKind } from '../modules/inventory/index'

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
