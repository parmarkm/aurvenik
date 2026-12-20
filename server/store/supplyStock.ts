import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { fromLegacy, type SupplyLot } from '../../shared/supply'
import { billedQuantities, readSupply } from './supplyRows'
import { readInventory } from './inventory'
import { heldPicks } from './materialLots'

type Reader = Pick<PgliteDatabase, 'select'>

export async function supplyLots(tx: Reader, now: Date): Promise<SupplyLot[]> {
  const entries = await readSupply(tx)
  const billed = billedQuantities(entries)
  const result: SupplyLot[] = []
  const deliveries = entries.filter(row => row.change.action === 'delivery' && row.change.accepted)
  for (const siteId of new Set(deliveries.map(row => row.siteId))) {
    const view = await readInventory(tx, now, undefined, siteId)
    const held = heldPicks(view)
    const lots = new Map(view.lots?.map(row => [row.receiptId, row]))
    for (const { change, kind, operationId: receiptId } of deliveries) {
      const lot = lots.get(receiptId)
      if (!lot || !kind || change.action !== 'delivery') continue
      const remaining = fromLegacy(lot.remaining, kind)
      const available = lot.expired ? 0 : Math.max(0, remaining - fromLegacy(held.get(receiptId) ?? 0, kind))
      const unbilled = change.accepted - (billed.get(receiptId) ?? 0)
      result.push({ receiptId, siteId, code: change.code, remaining, available, expired: lot.expired, unbilled })
    }
  }
  return result
}
