import { materialKey } from '../materials'
import { materialNeeds, type MaterialNeed } from '../inventory'
import type { AdviceInputs, ProductInput } from './types'

type Rate = { invoiceDate: string; amount: number; quantity: number }
type Item = Pick<MaterialNeed, 'kind' | 'name'>

const id = (item: Item) => item.kind + ':' + materialKey(item.name)

// Use the quantity-weighted, pre-tax price from the latest dated invoice day.
// Unpriced receipts establish stock but never supply an invented price.
function rates({ bills, today }: AdviceInputs) {
  const prices = new Map<string, Rate>()
  for (const { invoiceDate, lines } of bills) {
    if (invoiceDate > today) continue
    for (const line of lines) {
      const key = id(line)
      const previous = prices.get(key)
      if (previous && previous.invoiceDate > invoiceDate) continue
      const base = previous?.invoiceDate === invoiceDate ? previous : { amount: 0, quantity: 0 }
      prices.set(key, { invoiceDate, amount: base.amount + line.amount, quantity: base.quantity + line.quantity })
    }
  }
  return prices
}

function estimate(cost: Rate | undefined, quantity: number) {
  if (!cost) return {}
  const amount = Math.round(quantity * cost.amount / cost.quantity)
  return Number.isSafeInteger(amount) ? { cost: amount, invoiceDate: cost.invoiceDate } : {}
}

function totalCost(lines: { cost?: number }[]) {
  if (!lines.length || lines.some(line => line.cost === undefined)) return
  const total = lines.reduce((sum, line) => sum + (line.cost ?? 0), 0)
  return Number.isSafeInteger(total) ? total : undefined
}

function add(totals: Map<string, number>, item: MaterialNeed, copies = 1) {
  totals.set(id(item), (totals.get(id(item)) ?? 0) + item.quantity * copies)
}

function prepare(inputs: AdviceInputs) {
  const available = new Map(inputs.balances.map(row => [id(row), Math.max(0, row.available)]))
  const committed = new Map<string, number>()
  for (const need of inputs.pendingNeeds) add(committed, need)
  const pending = new Map(committed)
  const prices = rates(inputs)
  function balance(item: Item) {
    return { available: available.get(id(item)) ?? 0, committed: committed.get(id(item)) ?? 0 }
  }
  function pendingShortages(needs: MaterialNeed[]) {
    const distinct = new Map(needs.map(line => [id(line), line]))
    return [...distinct.values()].flatMap(item => {
      const quantity = (pending.get(id(item)) ?? 0) - balance(item).available
      return quantity > 0 ? [{ ...item, quantity }] : []
    })
  }
  return { committed, prices, balance, pendingShortages }
}

function draftEstimate(mix: MaterialNeed[], copies: number, rates: Map<string, Rate>) {
  if (!copies) return
  return totalCost(mix.map(item => estimate(rates.get(id(item)), copies * item.quantity)))
}

// A virtual budget is private to this read. No suggestion reserves physical stock.
// Budget drinks as separate cups to allow for per-ticket whole-gram rounding.
export function allocateMaterials(inputs: AdviceInputs) {
  const pool = prepare(inputs)
  return (product: ProductInput, quantity: number) => {
    const step = product.mode === 'batch' ? product.recipe?.yieldUnits : 1
    const pendingShortages = pool.pendingShortages(product.plannedNeeds ?? [])
    if (!quantity || !product.recipe || !step) return { pendingShortages, canMake: 0, lines: [] }
    const mix = materialNeeds(product.recipe, step)
    const requested = quantity / step
    let possible = requested
    const lines = mix.map(item => {
      const { available, committed } = pool.balance(item)
      const free = Math.max(0, available - committed)
      const needed = item.quantity * requested
      possible = Math.min(possible, Math.floor(free / item.quantity))
      return { ...item, quantity: needed, available, committed, short: Math.max(0, needed - free),
        ...estimate(pool.prices.get(id(item)), needed) }
    })
    for (const item of mix) add(pool.committed, item, possible)
    const canMake = product.mode === 'batch' ? Math.min(possible, Math.floor(999 / step)) * step : possible
    const draftCost = product.mode === 'batch' ? draftEstimate(mix, canMake / step, pool.prices) : undefined
    return { pendingShortages, canMake, lines, cost: totalCost(lines), draftCost }
  }
}
