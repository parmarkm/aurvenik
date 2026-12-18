import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { findMaterial, looksLikeMaterialCode, materialByCode, type MaterialItem } from '../../shared/materialCatalog'
import { MaterialError, materialKey } from '../../shared/materials'
import { readMaterialCatalog } from './materialCatalog'

type Reference = Pick<MaterialItem, 'kind' | 'name'>
type Reader = Pick<PgliteDatabase, 'select' | 'execute'>

// Historical stock identities are names within each kind. An unresolved SKU in a
// name field would create a second balance that the actual recipe could never use.
export async function checkMaterialNames(tx: Reader, refs: Reference[]) {
  if (!refs.length) return
  const catalog = await tx.execute(sql`SELECT to_regclass('production_material_catalog') AS installed`)
  if (!catalog.rows[0]?.installed) return
  const items = await readMaterialCatalog(tx)
  for (const { kind, name } of refs) {
    const item = materialByCode(items, name)
    if (!item && looksLikeMaterialCode(name) && !findMaterial(items, kind, name)) {
      throw new MaterialError('Unknown material code. Check the code or add the material first.', 400)
    }
    if (!item) continue
    if (item.kind !== kind) throw new MaterialError('Select ' + item.kind + ' for ' + item.code + ' · ' + item.name + '.', 400)
    if (materialKey(item.name) !== materialKey(name)) {
      throw new MaterialError('Choose “' + item.name + '” from Materials instead of entering its code in the name field.', 400)
    }
  }
}
