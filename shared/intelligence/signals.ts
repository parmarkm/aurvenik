import { reason } from '../advice/reason'
import type { AdviceRow } from '../advice/types'
import type { MaterialItem } from '../materialCatalog'
import type { Forecast, Outlook } from '../planning/forecast'

export type Signal = {
  kind: 'product' | 'material'
  id: string
  name: string
  urgent: boolean
  reason: string
  detail: string
}

type Materials = { items: MaterialItem[]; forecast: Forecast }
const check = (urgent: boolean, reason: string, detail: string) => ({ urgent, reason, detail })

// Café capacity is computed only for unmet demand. A zero there cannot establish a stockout.
function highDemand(row: AdviceRow) {
  const { expected, soldToday } = row.demand
  if (row.mode !== 'batch' || !expected || soldToday <= expected || row.outlet) return
  const supply = row.inTransit ? 'Check incoming units.' : row.bakery ? 'Review a bakery transfer.' : 'Review replenishment.'
  return check(true, 'Sales above forecast', soldToday + ' sold against ' + expected + ' expected. No free outlet stock. ' + supply)
}

function supplyGap(row: AdviceRow) {
  const missing = row.lines.filter(line => line.short > 0)
  const gaps = missing.slice(0, 2).map(line => {
    const unit = line.kind === 'ingredient' ? 'g' : line.short === 1 ? 'unit' : 'units'
    return line.short.toLocaleString('en-IN') + ' ' + unit + ' ' + line.name
  })
  if (!gaps.length) return reason(row, 'shortage')
  const extra = missing.length > 2 ? ' and ' + (missing.length - 2) + ' more' : ''
  const unit = row.mode === 'batch' ? 'units' : 'servings'
  return 'Supplies cover ' + row.canMake + ' of ' + row.quantity + ' ' + unit + '. Short by ' + gaps.join(', ') + extra + '.'
}

function production(row: AdviceRow) {
  const has = (key: AdviceRow['findings'][number]) => row.findings.includes(key)
  if (has('pendingShortage')) return check(true, 'Existing plans short', reason(row, 'pendingShortage'))
  const demand = highDemand(row)
  if (demand) return demand
  if (has('transfer') && !row.outlet) return check(true, 'Replenish outlet', reason(row, 'transfer'))
  if (has('shortage')) return check(true, 'Materials short', supplyGap(row))
  if (has('transfer')) return check(false, 'Review transfer', reason(row, 'transfer'))
  if (!row.gap) return
  if (has('recipe')) return check(false, 'Check recipe', reason(row, 'recipe'))
  if (!has('mix')) return
  if (has('waste')) return check(false, 'Recent waste', reason(row, 'waste'))
  if (has('surplus')) return check(false, 'Extra units', reason(row, 'surplus'))
  return check(false, 'Review batch', reason(row, 'mix'))
}

function supply(row: Outlook, item: MaterialItem, today: string) {
  const { plan, expired, expiring, firstLoss, pending } = row
  const amount = (n: number) => Math.ceil(n) + (item.kind === 'ingredient' ? ' g' : Math.ceil(n) === 1 ? ' unit' : ' units')
  if (expired) return check(true, 'Expired stock', amount(expired) + ' excluded from available stock. Review disposal.')
  if (pending.overdue) return check(true, 'Overdue delivery', 'Check the outstanding ' + amount(pending.overdue) + ' before ordering again.')
  if (plan.urgent && plan.shortage) {
    const action = plan.covered ? 'Confirm outstanding deliveries.' : 'Review replenishment now.'
    const when = plan.shortage === today ? 'today' : 'on ' + plan.shortage
    return check(true, 'Shortage expected', 'Demand may exceed supply ' + when + '. ' + action)
  }
  if (expiring && firstLoss) {
    return check(firstLoss <= today, 'Expiry risk', 'Up to ' + amount(expiring) + ' may go unused from ' + firstLoss + '. Review dated lots.')
  }
  if (plan.low && item.reorderLevel !== undefined) {
    return check(plan.urgent, 'Low stock', amount(row.available) + ' available. Check open orders and the reorder level.')
  }
  if (plan.shortage && plan.orderBy) {
    return check(false, 'Upcoming shortage', 'Review supply by ' + plan.orderBy + ' to cover demand on ' + plan.shortage + '.')
  }
}

function materialChecks({ items, forecast }: Materials): Signal[] {
  const catalog = new Map(items.map(item => [item.code, item]))
  return forecast.rows.flatMap(row => {
    const item = catalog.get(row.code)
    if (!item || !row.attention) return []
    const finding = supply(row, item, forecast.today)
    return finding ? [{ kind: 'material', id: row.code, name: item.name, ...finding }] : []
  })
}

function priority(a: Signal, b: Signal) {
  return Number(b.urgent) - Number(a.urgent) || a.name.localeCompare(b.name, 'en-IN')
    || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id)
}

export function intelligenceSignals(rows: AdviceRow[], materials: Materials): Signal[] {
  const products = rows.flatMap<Signal>(row => {
    const finding = production(row)
    return finding ? [{ kind: 'product', id: row.productId, name: row.name, ...finding }] : []
  })
  return [...products, ...materialChecks(materials)].sort(priority)
}
