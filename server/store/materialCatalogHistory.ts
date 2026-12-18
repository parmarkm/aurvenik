import { createHash } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { materialAlias, type MaterialItem } from '../../shared/materialCatalog'
import { identity } from './inventoryBalances'

type Reference = Pick<MaterialItem, 'kind' | 'name'>

// Bring only distinct identities across the database boundary, never batch details,
// inventory reasons or supplier invoices. An older recipe can still own live stock.
export async function referencedMaterials(tx: Pick<PgliteDatabase, 'execute'>) {
  const { rows } = await tx.execute<Reference>(sql`
    WITH recipes AS (
      SELECT ingredients, packaging FROM counter_recipe_history
      UNION ALL SELECT snapshot->'ingredients', snapshot->'packaging' FROM counter_batch_plans
    ), refs(kind, name) AS (
      SELECT 'ingredient', line->>'name' FROM recipes, jsonb_array_elements(ingredients) line
      UNION ALL SELECT 'packaging', line->>'name' FROM recipes, jsonb_array_elements(packaging) line
      UNION ALL SELECT receipt->>'kind', receipt->>'name' FROM production_material_receipts
      UNION ALL SELECT movement->>'kind', movement->>'name'
        FROM production_inventory_entries, jsonb_array_elements(effect->'movements') movement
      UNION ALL SELECT effect#>>'{review,kind}', effect#>>'{review,name}' FROM production_inventory_entries
    )
    SELECT DISTINCT kind, name FROM refs
      WHERE kind IN ('ingredient', 'packaging') AND name IS NOT NULL ORDER BY kind, name
  `)
  return rows
}

export function aliases(items: readonly MaterialItem[]) {
  const keys = new Set<string>()
  for (const { code, name, gtin } of items) {
    keys.add(materialAlias(code))
    keys.add(materialAlias(name))
    if (gtin) keys.add(materialAlias(gtin))
  }
  return keys
}

function existingCode(key: string, taken: Set<string>) {
  let suffix = 0
  while (true) {
    const hash = createHash('sha256').update(JSON.stringify([key, suffix++])).digest('hex')
    const value = 'LEG-' + hash.slice(0, 12).toUpperCase()
    if (!taken.has(materialAlias(value))) return value
  }
}

export function existingMaterials(items: MaterialItem[], references: Reference[]) {
  const known = new Set(items.map(identity))
  const taken = aliases(items)
  for (const { name } of references) taken.add(materialAlias(name))
  const existing: MaterialItem[] = []
  for (const ref of references) {
    const key = identity(ref)
    if (known.has(key)) continue
    const code = existingCode(key, taken)
    existing.push({ ...ref, code, source: 'existing', category: 'Existing materials' })
    known.add(key)
    taken.add(materialAlias(code))
  }
  return existing
}
