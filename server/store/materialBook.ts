import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { readMaterialBills } from './materialBills'
import { readMaterialCatalog } from './materialCatalog'
import { readInventory } from './inventory'

// A purchase must appear in both the register and the physical balances on the same refresh.
export function materialBook(db: PgliteDatabase, clock: () => Date) {
  return () => db.transaction(async tx => {
    const now = clock()
    const items = await readMaterialCatalog(tx)
    const bills = await readMaterialBills(tx)
    const view = await readInventory(tx, now, bills)
    return { items, bills, view }
  })
}
