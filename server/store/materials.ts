import { write } from './activity/context'
import { checkMaterialNames } from './materialCatalogNames'
import { isDeepStrictEqual } from 'node:util'
import { asc, eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MaterialError, materialKey, type MaterialReceipt, type MaterialReceiptInput, type MaterialTotal } from '../../shared/materials'

export const receipts = pgTable('production_material_receipts', {
  id: text().primaryKey(),
  receipt: jsonb().$type<MaterialReceipt>().notNull(),
})
export const createMaterials = sql`CREATE TABLE IF NOT EXISTS production_material_receipts (id text PRIMARY KEY, receipt jsonb NOT NULL)`

async function receive(db: PgliteDatabase, input: MaterialReceiptInput, actor: string, clock: () => Date) {
  return write(db, async tx => {
    const [prior] = await tx.select().from(receipts).where(eq(receipts.id, input.operationId))
    if (prior) {
      const { receivedAt, receivedBy, ...saved } = prior.receipt
      if (actor !== receivedBy || !isDeepStrictEqual(saved, input)) throw new MaterialError('This receipt ID was already used.', 409)
      return { ...saved, receivedAt, receivedBy }
    }
    await checkMaterialNames(tx, [input])
    const receipt = { ...input, receivedAt: clock().toISOString(), receivedBy: actor }
    await tx.insert(receipts).values({ id: input.operationId, receipt })
    return receipt
  })
}

export async function readReceipts(db: Pick<PgliteDatabase, 'select'>) {
  const rows = await db.select().from(receipts).orderBy(asc(receipts.id))
  return rows.map(row => row.receipt)
}

async function totals(db: PgliteDatabase): Promise<MaterialTotal[]> {
  const items = new Map<string, MaterialTotal>()
  for (const { kind, name, quantity } of await readReceipts(db)) {
    const key = materialKey(name)
    const identity = kind + ':' + key
    const row = items.get(identity)
    if (row) row.quantity += quantity
    else items.set(identity, { kind, key, name, quantity })
  }
  return [...items.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
}

export function materialsStore(db: PgliteDatabase, clock: () => Date) {
  return { totals: () => totals(db), receive: (input: MaterialReceiptInput, actor: string) => receive(db, input, actor, clock) }
}
