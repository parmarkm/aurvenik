import { allocateMaterials } from './capacity'
import { learnForecast } from './learning'
import { during } from '../planning/cycleHistory'
import { estimateDemand } from './demand'
import type { AdviceInputs, AdviceRow, Finding, ProductInput, Scenario } from './types'

function requirements(input: AdviceInputs, product: ProductInput, scenario?: Scenario) {
  const { productId, name, mode, sales, recipe, bakery, outlet, reserved, inTransit, planned, inProgress, waste } = product
  const item = { productId, name, mode, bakery, outlet, reserved, inTransit, planned, inProgress, waste }
  const base = estimateDemand(input.today, sales, input.periods, input.firstTradingDay)
  const special = input.periods.some(period => period.type === 'festival' && during(period, input.today))
  const learning = learnForecast(base.expected, product.history ?? [], special)
  const demand = { ...base, expected: learning.expected }
  const { capturedAt, openingForecast } = product
  const target = scenario?.productId === item.productId ? scenario.target : demand.expected
  const finished = item.bakery + item.outlet + item.reserved + item.inTransit
  const covered = demand.soldToday + finished + item.planned + item.inProgress
  const gap = Math.max(0, target - covered)
  const yieldUnits = recipe?.yieldUnits
  const size = item.mode === 'batch' ? yieldUnits : 1
  const quantity = yieldUnits && size ? Math.ceil(gap / size) * size : 0
  return { ...item, demand, target, gap, quantity, yieldUnits, recipeRevision: recipe?.revision,
    learning, festival: special, capturedAt, openingForecast }
}

type Projection = Omit<AdviceRow, 'findings'>

function demandSignals({ demand, target, waste }: Projection) {
  const list: Finding[] = []
  if (target !== demand.expected) list.push('target')
  if (waste) list.push('waste')
  if (demand.confidence === 'low') list.push('lowHistory')
  if (demand.event) list.push('event')
  if (demand.days >= 14 && demand.recent !== demand.previous) {
    list.push(demand.recent > demand.previous ? 'rising' : 'falling')
  }
  return list
}

function evidence(row: Projection) {
  const list: Finding[] = []
  if (row.pendingShortages?.length) list.push('pendingShortage')
  if (row.lines.some(line => line.short)) list.push('shortage')
  if (row.target > row.demand.soldToday + row.outlet + row.reserved + row.inTransit && row.bakery) list.push('transfer')
  if (row.inTransit) list.push('incoming')
  if (row.planned) list.push('planned')
  if (row.inProgress) list.push('inProgress')
  if (!row.yieldUnits) list.push('recipe')
  if (row.canMake) list.push(row.mode === 'batch' ? 'mix' : 'cafe')
  if (row.quantity > row.gap) list.push('surplus')
  if (!row.gap && !row.pendingShortages?.length) list.push('covered')
  if (row.lines.length && row.cost === undefined) list.push('costUnknown')
  return [...list, ...demandSignals(row)]
}

function priority(row: AdviceRow) {
  if (row.findings.includes('pendingShortage')) return 0
  if (row.findings.includes('shortage')) return 1
  if (row.findings.includes('transfer')) return 2
  if (row.gap) return 3
  if (row.planned || row.inProgress || row.inTransit || row.waste) return 4
  return row.yieldUnits ? 5 : 6
}

export function productionForecast(input: AdviceInputs, scenario?: Scenario): AdviceRow[] {
  const allocate = allocateMaterials(input)
  const candidates = input.products.map(product => ({ product, basis: requirements(input, product, scenario) }))
  // Protect café demand first, then bake for the largest gaps first. Stable IDs break ties.
  candidates.sort(({ basis: a }, { basis: b }) => b.mode.localeCompare(a.mode)
    || b.gap - a.gap || a.productId.localeCompare(b.productId))
  return candidates.map(({ product, basis }) => {
    const row = { ...basis, ...allocate(product, basis.quantity) }
    return { ...row, findings: evidence(row) }
  }).sort((a, b) => priority(a) - priority(b) || b.gap - a.gap || a.name.localeCompare(b.name))
}
