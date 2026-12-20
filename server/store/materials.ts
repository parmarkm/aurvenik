import { hasSupply } from './supplyRows'
import { write } from './activity/context'
import { checkMaterialNames } from './materialCatalogNames'
import { isDeepStrictEqual } from 'node:util'
import { findReceipt, insertReceipt, readReceipts } from './receiptRows'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MaterialError, materialKey, type MaterialReceiptInput, type MaterialTotal } from '../../shared/materials'

export { createMaterials, readReceipts } from './receiptRows'

async function receive(db: PgliteDatabase, input: MaterialReceiptInput, actor: string, clock: () => Date) {
  return write(db, async tx => {
    const prior = await findReceipt(tx, input.operationId)
    if (prior) {
      const { receivedAt, receivedBy, ...saved } = prior
      if (actor !== receivedBy || !isDeepStrictEqual(saved, input)) throw new MaterialError('This receipt ID was already used.', 409)
      return { ...saved, receivedAt, receivedBy }
    }
    if (await hasSupply(tx, input.operationId)) throw new MaterialError('Already recorded in site stock.', 409)
    await checkMaterialNames(tx, [input])
    const receipt = { ...input, receivedAt: clock().toISOString(), receivedBy: actor }
    await insertReceipt(tx, receipt)
    return receipt
  })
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
