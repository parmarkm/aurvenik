import { blankFormula, formulaSchema, type Formula } from '../../shared/formula'
import type { Draft } from '../../shared/studio'
import type { StudioClient } from '../studioClient'

export type Seed = NonNullable<StudioClient['initial']>
export const panes = ['Overview', 'Ingredients', 'Check pick', 'Method', 'Programme', 'Chef view'] as const
export type Pane = typeof panes[number]

export function openingPane(client: StudioClient): Pane {
  switch (client.intent?.action) {
    case 'saveProgramme': return 'Programme'
    case 'previewPick': return 'Check pick'
    case 'attachEvidence': return 'Method'
    default: return 'Overview'
  }
}

export function latest(drafts: Draft[]) {
  return Array.from(new Map(drafts.map(d => [d.formula.sku, d])).values())
}

export function scannedSku(value: string) {
  const sku = value.trim().replace(/^\]C0/, '').toUpperCase()
  return /[A-Z]/.test(sku) && /^[A-Z0-9_-]{1,64}$/.test(sku) ? sku : undefined
}

export function matches(f: Formula, query: string) {
  if (query.startsWith(']C')) return f.sku === scannedSku(query)
  const terms = [f.name, f.sku, f.productId, f.diet, f.range, ...f.ingredients.flatMap(i => [i.material, i.code])]
  return terms.join(' ').toLowerCase().includes(query.trim().toLowerCase())
}

export function candidates({ book, intent }: StudioClient) {
  return latest(book.drafts).filter(({ formula: f }) =>
    (!intent?.sku || f.sku === intent.sku) &&
    (!intent?.name || matches(f, intent.name)) &&
    (!intent?.productId || intent.productId === f.productId) &&
    (!intent?.grams || f.unitMg === intent.grams * 1000) &&
    (!intent?.diet || f.diet.toLowerCase().split(/\W+/).includes(intent.diet)))
}

export function manual({ intent }: StudioClient): Seed {
  const formula = blankFormula('', intent?.name)
  return {
    formula: { ...formula, diet: intent?.diet ?? '', productId: intent?.productId ?? '', unitMg: (intent?.grams ?? 0) * 1000 },
    reason: 'Initial draft',
  }
}

export function resume(draft: Draft): Seed {
  const { formula, referenceId, parentTrialId, legacyId, legacyRevision } = draft
  return { formula, referenceId, parentTrialId, legacyId, legacyRevision, reason: '' }
}

export function prepare(client: StudioClient): Seed | undefined {
  if (client.initial) return client.initial
  const { intent } = client
  if (!intent || intent.action === 'getReference') return
  const options = candidates(client)
  if (intent.action === 'saveDraft' && !options.length && (!intent?.name || !client.book.references.length)) return manual(client)
  if (options.length === 1 && (intent.sku || intent.productId)) return resume(options[0])
}

export function variant(draft: Draft, photos: boolean): Seed {
  const source = draft.formula
  return {
    formula: { ...source, sku: '', photos: photos ? source.photos : [],
      steps: source.steps.map(step => ({ ...step, photos: photos ? step.photos : [] })) },
    reason: 'New variant copied from ' + source.sku + ' revision ' + draft.revision,
  }
}

export function saveIssue(formula: Formula, reason: string) {
  const parsed = formulaSchema.safeParse(formula)
  if (!parsed.success) {
    return parsed.error.issues.map(issue => [issue.path.join('.'), issue.message].filter(Boolean).join(' · ')).join(' · ')
  }
  if (!reason.trim() || reason.trim().length > 500) return 'Give a change reason of up to 500 characters.'
}
