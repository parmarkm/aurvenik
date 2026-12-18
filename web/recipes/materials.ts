import { findMaterial, looksLikeMaterialCode, materialByCode, type MaterialItem } from '../../shared/materialCatalog'
import type { InventoryBalance } from '../../shared/inventory'
import { materialKey } from '../../shared/materials'
import type { Fields } from './draft'

type Kind = MaterialItem['kind']
type Catalog = readonly MaterialItem[]

function resolve(items: Catalog, kind: Kind, name: string) {
  const item = findMaterial(items, kind, name)
  if (item) return item.name
  const other = materialByCode(items, name)
  if (other) throw new Error(other.code + ' is for ' + other.kind + ' stock. Check the material type.')
  if (looksLikeMaterialCode(name)) {
    throw new Error('Check the material code or use the full name from Inventory management.')
  }
  // A new recipe can introduce a previously unlisted material by name.
  return name
}

export function resolveRecipe(draft: Fields['draft'], items: Catalog): Fields['draft'] {
  switch (draft.action) {
    case 'create':
      return { ...draft, lines: draft.lines.map(line => ({ ...line, name: resolve(items, 'ingredient', line.name) })) }
    case 'packaging':
      return { ...draft, lines: draft.lines.map(line => ({ ...line, name: resolve(items, 'packaging', line.name) })) }
    default: return draft
  }
}

export function availableText(rows: InventoryBalance[] | undefined, kind: Kind, name: string) {
  if (!rows) return 'Stock unavailable'
  const key = materialKey(name)
  const balance = rows.find(row => row.kind === kind && row.key === key)
  const available = balance?.available ?? 0
  const unit = kind === 'ingredient' ? 'g' : available === 1 ? 'unit' : 'units'
  return available.toLocaleString('en-IN') + ' ' + unit + ' available'
}
