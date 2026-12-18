import type { PurchasedStock } from '../../shared/closing'
import type { ShortageTotals } from '../../shared/shortages'

export type DashboardBatch = {
  number: number
  productId: string
  name: string
  planned: number
  readyAt?: string
  stage?: string
  expiry: string
  produced: number
  purchase?: PurchasedStock
  sold: number
  bakery: number
  outlet: number
  availableBakery: number
  availableOutlet: number
  transit: number
  reserved: number
  pendingWaste: number
  shortages?: ShortageTotals
  waste: number
  requested: number
  expired: boolean
}

export type DashboardData = {
  asOf: string
  today: string
  day: string
  cutoff: string
  materials?: { shortages: number; pending: number; alerts?: number }
  sales?: { total: number; count: number; units: number }
  batches: DashboardBatch[]
}

const filters = {
  all: /^(?:the |live |operations |operational |stock |inventory |production )?(?:dashboard|stock levels|inventory overview|stock overview|live stock|batch stock)$/,
  production: /^(?:production|production status|production queue|batches in progress|ready times)$/,
  expiry: /^(?:expiry|expiry alerts|expired batches|expiring (?:batches|stock)|batches expiring today)$/,
  requests: /^(?:(?:outstanding |pending )?(?:stock |replenishment )?requests|replenishment)$/,
  waste: /^(?:waste|waste overview|batch waste)$/,
  transit: /^(?:(?:stock|batches) in transit|transfers|in transit)$/,
}

export type DashboardFilter = keyof typeof filters
export type DashboardQuery = { filter: DashboardFilter; search?: string }

export function dashboardPrompt(text: string): DashboardQuery | undefined {
  const normalized = text.trim().toLowerCase().replace(/\s+/g, ' ').replace(/[.?]$/, '')
  const request = normalized.replace(/^(?:please )?(?:open|show|view|check|list|review) (?:me )?/, '')
  const [name, search, ...extra] = request.split(' for ')
  if (extra.length || (search !== undefined && !/^[\p{L}\p{N} .#'’-]{1,80}$/u.test(search))) return
  const filter = (Object.keys(filters) as DashboardFilter[]).find(key => filters[key].test(name))
  if (filter) return search ? { filter, search } : { filter }
}
