import type { AdviceBook, AdviceRow } from '../../../shared/advice/types'
import { menuKey } from '../../../shared/products'
import type { Choice } from './Products'

export function selectedProduct(book: AdviceBook, id?: string, name?: string) {
  if (id) return book.rows.find(row => row.productId === id)?.productId
  if (!name) return book.rows[0]?.productId
  const rows = book.rows.filter(row => menuKey(row.name) === menuKey(name))
  if (rows.length === 1) return rows[0].productId
}

export function targetValue(value: string) {
  if (/^\d{1,4}$/.test(value)) return Number(value)
}

export function canDraft(row: AdviceRow) {
  return row.mode === 'batch' && !!row.yieldUnits && row.canMake > 0 && row.canMake <= 999 && row.canMake % row.yieldUnits === 0
}

function summary(row: AdviceRow) {
  if (row.pendingShortages?.length) return 'Check pending plans'
  if (!row.recipeRevision) return 'Add recipe'
  if (!row.yieldUnits) return 'Set recipe yield'
  if (row.findings.includes('shortage')) return 'Check materials'
  if (row.mode === 'made-to-order') return 'Café · Made to order'
  if (row.canMake) return 'Bake ' + row.canMake
  if (row.findings.includes('transfer')) return 'Transfer stock'
  if (!row.target) return 'Check sales target'
  return 'Demand covered'
}

export function choice(row: AdviceRow): Choice {
  const alert = !!row.pendingShortages?.length || row.findings.includes('shortage')
  return { productId: row.productId, name: row.name, summary: summary(row), alert }
}
