import type { Company } from './company'
import { registrationOn, type Registration } from './registration'
import type { Site } from './site'

const kinds = ['sale', 'bill', 'batch'] as const
export type SourceKind = typeof kinds[number]
export type MappingSource = { kind: SourceKind; reference: string; date: string; amount: number }
type MappingContext = {
  company: Company | null
  linked: boolean
  sites: Site[]
  periods: Registration[]
  sources: MappingSource[]
}
export type MappingRow = MappingSource & {
  siteCode: string | null
  status: 'registered' | 'unregistered' | 'unknown'
  gstin: string
  reason: string | null
}
type Totals = { count: number; total: number }
export type MappingGroup = { kind: SourceKind; source: Totals; candidate: Totals; unresolved: Totals }
export type MappingPreview = {
  companyName: string | null
  linked: boolean
  groups: MappingGroup[]
  rows: MappingRow[]
  page: number
  pages: number
}

function candidates(sites: Site[], kind: SourceKind) {
  if (kind === 'sale') return sites.filter(site => site.activities.some(a => a === 'cafe' || a === 'retail'))
  if (kind === 'batch') return sites.filter(site => site.activities.includes('bakery'))
  // Historical bills have no receiving site. A supplier address cannot identify it.
  return sites
}

function target(context: MappingContext, kind: SourceKind) {
  if (!context.company) return 'Record the company first.'
  if (!context.linked) return 'Link the trading brand first.'
  const options = candidates(context.sites.filter(s => s.companyId === context.company?.id), kind)
  if (!options.length) return 'No matching operating site.'
  if (options.length > 1) return kind === 'bill' ? 'Receiving site unknown.' : 'Several sites match.'
  return options[0]
}

function classify(source: MappingSource, site: Site | string, periods: Registration[]): MappingRow {
  const pending = { ...source, status: 'unknown' as const, siteCode: null, gstin: '' }
  if (typeof site === 'string') return { ...pending, reason: site }
  const period = registrationOn(periods, site.id, source.date)
  if (!period) return {
    ...pending, siteCode: site.code,
    reason: source.date ? 'No reviewed registration for this date.' : 'Missing source date.',
  }
  return { ...source, siteCode: site.code, status: period.status, gstin: period.gstin, reason: null }
}

function add(totals: Totals, amount: number) {
  if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(totals.total + amount)) {
    throw new Error('Unable to calculate exact control totals.')
  }
  totals.count++
  totals.total += amount
}

function group(kind: SourceKind): MappingGroup {
  return { kind, source: { count: 0, total: 0 }, candidate: { count: 0, total: 0 }, unresolved: { count: 0, total: 0 } }
}

const pageSize = 20

export function previewMapping(context: MappingContext, requestedPage = 1): MappingPreview {
  const pages = Math.max(1, Math.ceil(context.sources.length / pageSize))
  const page = Math.min(pages, Math.max(1, requestedPage))
  const offset = (page - 1) * pageSize
  const rows: MappingRow[] = []
  const summaries = new Map(kinds.map(kind => [kind, { totals: group(kind), site: target(context, kind) }]))
  context.sources.forEach((source, index) => {
    const { totals, site } = summaries.get(source.kind)!
    const row = classify(source, site, context.periods)
    add(totals.source, row.amount)
    add(row.reason ? totals.unresolved : totals.candidate, row.amount)
    if (index >= offset && index < offset + pageSize) rows.push(row)
  })
  const groups = Array.from(summaries.values(), entry => entry.totals)
  return { companyName: context.company?.legalName ?? null, linked: context.linked, groups, rows, page, pages }
}
