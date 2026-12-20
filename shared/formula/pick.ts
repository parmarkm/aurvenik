import { checkLinks } from './links'
import { supplyPick } from '../supply'
import type { Formula, Ingredient } from './schema'

type Stock = Record<string, number>
type Entry = { line: Ingredient; prepared: number; extra: number }

export type PickRow = ReturnType<typeof calculate>

function checked(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError('Quantity outside the supported range.')
  return value
}

function scale(value: number, base: number, units: number) {
  if (![base, units].every(n => Number.isInteger(n) && n >= 1 && n <= 999)) {
    throw new RangeError('Check base and requested yield (1 to 999).')
  }
  const scaled = BigInt(checked(value)) * BigInt(units)
  if (scaled % BigInt(base)) throw new RangeError('Scale needs a fraction of a base unit. Choose a different yield.')
  return checked(Number(scaled / BigInt(base)))
}

export function scaleIngredient(line: Ingredient, base: number, units: number) {
  return scale(line.quantity, base, units)
}

function convert(line: Ingredient) {
  if (!line.mgPerUnit) return line
  if (line.unit === 'mg' || !line.conversion.trim()) throw new RangeError('Review the material conversion for ' + line.material)
  const quantity = checked(line.quantity * line.mgPerUnit)
  return { ...line, quantity, unit: 'mg' as const }
}

function key(line: Ingredient) {
  return line.code ? 'code/' + line.code : line.ref ? 'ref/' + line.ref : 'name/' + line.material.trim().toLowerCase()
}

function consolidate(rows: Map<string, Entry>, source: Ingredient, base: number, units: number) {
  const quantity = scaleIngredient(source, base, units)
  if (!quantity) throw new RangeError('Enter a positive prepared amount.')
  if (source.transferFrom) return
  const line = convert({ ...source, quantity })
  const id = key(line)
  const entry = rows.get(id) ?? { line, prepared: 0, extra: 0 }
  const settings = ['unit', 'pack', 'recoveryBps', 'allowanceBps', 'reserve', 'grade', 'condition'] as const
  if (settings.some(k => entry.line[k] !== line[k])) {
    throw new RangeError('Use the same unit, condition and purchasing settings for ' + line.material + ' across components.')
  }
  entry.prepared = checked(entry.prepared + line.quantity)
  entry.extra = checked(entry.extra + scale(line.extra, base, units))
  rows.set(id, entry)
}

function calculate({ line, prepared, extra }: Entry, stock: Stock) {
  const { material, code, unit, pack, recoveryBps, allowanceBps, reserve, grade, condition, ref } = line
  const available = (unit === 'mg' || unit === 'count') && code && Object.hasOwn(stock, code) ? checked(stock[code]) : undefined
  const estimate = supplyPick({
    action: 'spec', grade, condition, effective: '', code, pack, recoveryBps, allowanceBps, reserve: reserve + extra,
  }, prepared, available)
  Object.values(estimate).forEach(checked)
  const shortage = available === undefined ? undefined : Math.max(0, estimate.required - available)
  return {
    ...estimate, packs: shortage === undefined ? undefined : estimate.packs,
    buy: shortage === undefined ? undefined : estimate.buy, material, code, unit, prepared, available, shortage, reserve, extra, pack, ref, recoveryBps,
    referenceGross: line.referenceGross, referencePrepared: line.referencePrepared,
  }
}

export function previewPick(formula: Formula, units = formula.yieldUnits, stock: Stock = {}) {
  const problem = checkLinks(formula)
  if (problem) throw new RangeError(problem)
  const rows = new Map<string, Entry>()
  for (const line of formula.ingredients) consolidate(rows, line, formula.yieldUnits, units)
  return Array.from(rows.values(), row => calculate(row, stock))
}
