import type { StaffIdentity } from '../../../shared/staff'
import type { Site } from '../../../shared/site'
import type { StudioBook } from '../../../shared/studio'
import type { TrialBook } from '../../../shared/trials'
import { readMaterialCatalog } from '../materialCatalog'
import { supplyLots } from '../supplyStock'
import { history, type Effect } from './rows'
import { bakery, denied, type Reader } from './scope'

export async function materials(tx: Reader, siteId: string, now: Date) {
  const catalog = await readMaterialCatalog(tx)
  const availability = new Map<string, number>()
  for (const lot of await supplyLots(tx, now)) {
    if (lot.siteId === siteId) availability.set(lot.code, (availability.get(lot.code) ?? 0) + lot.available)
  }
  return catalog.map(({ code, kind, name }) => ({ code, kind, name, available: availability.get(code) ?? 0 }))
}

function latest<T extends { id: string }>(records: T[]) {
  return [...new Map(records.map(row => [row.id, row])).values()]
}

export function project(effects: Effect[]) {
  const changes = effects.flatMap(row => row.trials ?? [])
  const trials: TrialBook = {
    runs: latest(changes.flatMap(row => row.runs)),
    reviews: latest(changes.flatMap(row => row.reviews)),
    releases: latest(changes.flatMap(row => row.releases)),
  }
  return {
    revision: effects.length,
    references: effects.flatMap(row => row.reference ?? []),
    drafts: effects.flatMap(row => row.draft ?? []),
    evidence: effects.flatMap(row => row.evidence ?? []),
    links: effects.flatMap(row => row.link ?? []),
    trials,
  }
}

export type State = ReturnType<typeof project>

export async function snapshot(tx: Reader, actor: StaffIdentity, siteId: string | undefined, now: Date): Promise<StudioBook> {
  const site: Site | undefined = await bakery(tx, actor)
  if (siteId !== undefined && site?.id !== siteId) denied()
  if (!site) return { actor, sites: [], materials: [], ...project([]) }
  const rows = await history(tx, site.id)
  return { actor, sites: [site], materials: await materials(tx, site.id, now), ...project(rows.map(row => row.effect)) }
}
