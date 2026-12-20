import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { InventoryMovement, InventoryReview, MaterialPick } from '../../shared/inventory'
import { toLegacy, type SupplyEntry } from '../../shared/supply'
import { readSupply } from './supplyRows'
import { readMapping } from './workforce'

function arrivals(entries: SupplyEntry[]) {
  return entries.flatMap(({ operationId: receiptId, change, kind, name, at: receivedAt, priorDeficit }) => {
    if (change.action !== 'delivery' || !change.accepted || !kind || !name) return []
    const line = { code: change.code, lot: change.lot, kind, name, receiptId, expiry: change.expiry, quantity: toLegacy(change.accepted, kind),
      priorDeficit: toLegacy(priorDeficit ?? 0, kind) }
    return [{ line, receivedAt }]
  })
}

// A safe return reverses only the returned part of the original pick. Discard
// is already part of the issue. Neither trial action is production demand.
function physical(entries: SupplyEntry[]) {
  const movements: InventoryMovement[] = []
  const issues = new Map<string, string>()
  for (const { change, at, actor, kind, name, operationId } of entries) {
    if (!kind || !name) continue
    const item = { kind, name, at, actor }
    if (change.action === 'delivery' && change.accepted) {
      movements.push({ ...item, type: 'receipt', quantity: toLegacy(change.accepted, kind), receiptId: operationId })
    }
    if (change.action === 'issue') issues.set(operationId, change.receiptId)
    if (change.action !== 'issue' && change.action !== 'reconcile') continue
    const issue = change.action === 'issue'
    const receiptId = issue ? change.receiptId : issues.get(change.issueId)
    const quantity = toLegacy(issue ? -change.quantity : change.returned, kind)
    if (quantity && receiptId) movements.push({ ...item, quantity, type: 'adjustment',
      trialAction: issue ? 'issue' : 'return', picks: [{ receiptId, quantity: -quantity }] })
  }
  return movements
}

// A single consumption can draw both shared legacy stock and a site's lots.
// Exclude only the foreign part, even for a pending hold or old saved pick.
function split(picks: MaterialPick[], foreign: Set<string>) {
  const local = picks.filter(row => !foreign.has(row.receiptId))
  const excluded = picks.reduce((n, row) => n + (foreign.has(row.receiptId) ? row.quantity : 0), 0)
  return { local, excluded }
}

function movement(row: InventoryMovement, foreign: Set<string>) {
  if (!row.picks) return [row]
  const { local, excluded } = split(row.picks, foreign)
  if (!excluded) return [row]
  const quantity = Math.round((row.quantity + excluded) * 1000) / 1000
  return quantity ? [{ ...row, quantity, picks: local }] : []
}

function hold(row: InventoryReview, foreign: Set<string>) {
  if (!row.heldPicks || row.status !== 'pending') return row
  const { local, excluded } = split(row.heldPicks, foreign)
  const expected = row.action === 'count' ? row.expected - excluded : row.expected
  const quantity = row.action === 'dispose' ? row.quantity - excluded : row.quantity
  return { ...row, heldPicks: local, expected, quantity }
}

// A previous shared shortage can be covered only once. Other sites see the
// settled deficit without acquiring the new lot or any spare units.
function credits(entries: SupplyEntry[], foreign: Set<string>): InventoryMovement[] {
  return entries.flatMap(({ operationId, priorDeficit, kind, name, at, actor }) => {
    if (!foreign.has(operationId) || !priorDeficit || !kind || !name) return []
    return [{ kind, name, at, actor, type: 'adjustment', reason: 'Shared shortage covered',
      quantity: toLegacy(priorDeficit, kind) }]
  })
}

export async function supplyProjection(tx: Pick<PgliteDatabase, 'select'>, siteId?: string) {
  const events = await readSupply(tx)
  const site = siteId ?? (events.length ? (await readMapping(tx))?.bakeryId : undefined)
  const entries = site === 'all' ? events : events.filter(row => row.siteId === site)
  const foreign = new Set(events.filter(row => site !== 'all' && row.siteId !== site && row.change.action === 'delivery')
    .map(row => row.operationId))
  return {
    lots: arrivals(entries),
    movements: [...physical(entries), ...credits(events, foreign)],
    revisions: events.filter(row => site === 'all' || row.siteId === site || row.priorDeficit).map(row => row.operationId),
    include: (rows: InventoryMovement[]) => foreign.size ? rows.flatMap(row => movement(row, foreign)) : rows,
    reviews: (rows: InventoryReview[]) => foreign.size ? rows.map(row => hold(row, foreign)) : rows,
  }
}
