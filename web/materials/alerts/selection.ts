import type { MaterialItem } from '../../../shared/materialCatalog'
import type { Outlook } from '../../../shared/planning/forecast'
import type { AlertFilter } from '../../../shared/planning/prompt'

export const labels: Record<AlertFilter, string> = {
  attention: 'Needs attention', urgent: 'Order due', risk: 'May run out', expiry: 'Waste & expiry',
  cost: 'High prices', cycle: 'Festivals & seasons', credit: 'Credit available', all: 'All tracked',
}

export const match: Record<AlertFilter, (row: Outlook) => boolean> = {
  attention: row => row.attention,
  urgent: row => row.plan.urgent,
  risk: row => !!row.plan.shortage || row.available <= 0,
  expiry: row => !!(row.trend.waste || row.expiring || row.expired),
  cost: row => row.cycles.highPrice,
  cycle: row => row.cycles.contexts.length > 0,
  credit: row => row.suppliers.some(s => s.eligibleCredit),
  all: () => true,
}

export function findRows(items: MaterialItem[], rows: Outlook[], filter: AlertFilter, text: string) {
  const catalog = new Map(items.map(item => [item.code, item]))
  const search = text.toLowerCase().trim()
  const exact = catalog.has(search.toUpperCase())
  return rows.filter(match[filter]).flatMap(row => {
    const item = catalog.get(row.code)
    if (!item) return []
    const found = exact ? row.code === search.toUpperCase() :
      [item.name, item.code, item.gtin].some(value => value?.toLowerCase().includes(search))
    return found ? [{ item, row }] : []
  })
}

export function reasons({ cycles, plan, pending, expiring, expired, available, trend }: Outlook) {
  const calendar = cycles.contexts.find(c => c.stockouts || c.expensiveDays || c.factor !== 1)
  const reasons = [
    pending.overdue && 'Overdue PO', plan.late && 'Expedite', plan.low && (available <= 0 ? (trend.first ? 'Out of stock' : 'Check opening stock') : 'Low stock'),
    expired && 'Expired', expiring && 'Expiry risk', cycles.highPrice && 'High price', trend.waste && 'Recent waste', calendar?.name,
  ].filter(Boolean)
  return reasons.join(' · ') || (plan.shortage ? 'Restock soon' : trend.rate ? 'On track' : 'Waiting for usage')
}
