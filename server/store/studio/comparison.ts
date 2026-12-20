import { isDeepStrictEqual } from 'node:util'
import type { Reference, ReferenceVariant } from '../../../shared/reference'
import type { ReferenceCard, StudioPreview } from '../../../shared/studio'
import type { State } from './book'
import type { Reader } from './scope'
import { variantsAt } from './sources'

type Comparison = StudioPreview['variants'][number]
type Known = { card: ReferenceCard; variant: ReferenceVariant }

function changes(before: ReferenceVariant, after: ReferenceVariant) {
  const keys = ['components', 'totals', 'equipment', 'diet', 'targetUnitMg', 'yieldUnits', 'methodScope', 'details'] as const
  const differences: string[] = keys.filter(field => !isDeepStrictEqual(before[field], after[field]))
  for (const line of after.totals) {
    const previous = before.totals.find(row => row.ref === line.ref)?.preparedMg
    if (previous !== line.preparedMg) differences.push(line.ref + ' · ' + (previous ?? 'new') + ' → ' + line.preparedMg + ' mg')
  }
  if (!differences.length && before.hash !== after.hash) differences.push('Guide or method changed')
  return differences
}

function match(source: Reference, next: ReferenceVariant, prior: Known[]): Comparison {
  const { productId, sku, name, missing } = next
  const row = { productId, sku, name, missing }
  if (!prior.length) return { ...row, status: 'new' }
  const sameMaster = prior.find(item => item.card.master === source.master)
  const { card, variant } = sameMaster ?? prior.at(-1)!
  if (variant.productId !== productId) {
    return { ...row, status: 'conflict', differences: ['SKU already assigned to ' + variant.productId] }
  }
  const differences = changes(variant, next)
  if (sameMaster && variant.hash !== next.hash) return { ...row, status: 'conflict', differences }
  if (sameMaster && card.revision === source.revision) return { ...row, status: 'matched' }
  differences.unshift(card.revision + ' → ' + source.revision + ' · master ' + card.master + ' → ' + source.master)
  return { ...row, status: 'changed', differences }
}

export async function compare(tx: Reader, siteId: string, source: Reference, state: State): Promise<Comparison[]> {
  const known = new Map<string, Known[]>()
  for (const card of state.references) {
    for (const variant of await variantsAt(tx, siteId, card)) {
      known.set(variant.sku, [...known.get(variant.sku) ?? [], { card, variant }])
    }
  }
  return source.variants.map(variant => {
    if (!known.has(variant.sku) && state.drafts.some(draft => draft.formula.sku === variant.sku)) {
      const { productId, sku, name, missing } = variant
      return { productId, sku, name, missing, status: 'conflict', differences: ['SKU already used by a manual draft'] }
    }
    return match(source, variant, known.get(variant.sku) ?? [])
  })
}
