import type { DashboardBatch, DashboardFilter } from '../../shared/dashboard'
import { planCode, planNumber } from '../../shared/planCode'

type Batch = DashboardBatch

export const filters: { key: DashboardFilter; label: string; hint?: string }[] = [
  { key: 'all', label: 'All batches' },
  { key: 'production', label: 'Production', hint: 'Planned and in progress, awaiting actual output.' },
  { key: 'requests', label: 'Requests', hint: 'Outlet requests still awaiting dispatch.' },
  { key: 'transit', label: 'In transit', hint: 'Dispatched units awaiting receipt at the outlet.' },
  { key: 'expiry', label: 'Expiry', hint: 'Remaining stock that expires today or has already expired.' },
  { key: 'waste', label: 'Waste', hint: 'Reported waste awaiting approval and approved waste.' },
]

export function inFilter(row: Batch, filter: DashboardFilter, today: string) {
  switch (filter) {
    case 'all': return true
    case 'production': return !row.produced
    case 'requests': return row.requested > 0
    case 'transit': return row.transit > 0
    case 'expiry': return (row.expired || row.expiry === today) && row.bakery + row.transit + row.outlet > 0
    case 'waste': return row.pendingWaste + row.waste > 0
  }
}

export function searchBatches(batches: Batch[], input = '') {
  const term = input.trim().toLowerCase()
  if (!term) return batches
  const shortCode = /^(?:plan )?#?(\d+)$/.exec(term)
  const number = planNumber(term) ?? (shortCode ? Number(shortCode[1]) : undefined)
  if (number !== undefined) return batches.filter(row => row.number === number)
  const prefix = /^p\d+$/.test(term)
  return batches.filter(row => row.name.toLowerCase().includes(term) ||
    (prefix && planCode(row.number).startsWith(term.toUpperCase())))
}

export function stockTotals(batches: Batch[]) {
  return batches.reduce((stock, row) => ({
    bakery: stock.bakery + row.availableBakery,
    transit: stock.transit + row.transit,
    outlet: stock.outlet + row.availableOutlet,
    reserved: stock.reserved + row.reserved,
  }), { bakery: 0, transit: 0, outlet: 0, reserved: 0 })
}
