import { StudioError, type Draft, type StudioChange } from '../../../shared/studio'
import { readMaterialCatalog } from '../materialCatalog'
import { readRecipe } from '../recipeRows'
import type { State } from './book'
import type { Reader } from './scope'
import { variantsAt } from './sources'

type Edit = Extract<StudioChange, { action: 'saveDraft' | 'saveProgramme' }>

async function checkLegacy(tx: Reader, change: Edit, prior?: Draft) {
  const { legacyId, legacyRevision } = change
  if (!legacyId && !legacyRevision) return
  if (!legacyId || !legacyRevision || change.referenceId) throw new StudioError('Check the original recipe and revision.', 400)
  if (prior?.legacyId === legacyId && prior.legacyRevision === legacyRevision) return
  const recipe = await readRecipe(tx, legacyId)
  if (recipe?.revision !== legacyRevision) throw new StudioError('The legacy recipe changed. Review the latest copy.', 409)
}

async function checkReference(tx: Reader, siteId: string, state: State, change: Edit) {
  const { referenceId, formula, parentTrialId } = change
  if (parentTrialId && !state.trials.runs.some(row => row.id === parentTrialId && row.sku === formula.sku)) {
    throw new StudioError('Choose a parent trial for this SKU.', 409)
  }
  const imported = state.references.some(card => card.skus.includes(formula.sku))
  if (!referenceId && !imported) return
  const card = state.references.find(row => row.id === referenceId)
  if (!card) throw new StudioError('Open the matching reference before editing this SKU.', 409)
  const variants = await variantsAt(tx, siteId, card)
  if (!variants.some(row => row.sku === formula.sku && row.productId === formula.productId)) {
    throw new StudioError('Choose the pinned product and variant.', 409)
  }
}

function checkPhotos(state: State, change: Edit) {
  const { photos, steps } = change.formula
  const files = new Set(state.evidence.filter(row => !row.runId).map(row => row.id))
  for (const id of [...photos, ...steps.flatMap(step => step.photos)]) {
    if (!files.has(id)) throw new StudioError('Choose a saved method or reference photo.', 409)
  }
}

async function checkIngredients(tx: Reader, state: State, change: Edit) {
  const catalog = await readMaterialCatalog(tx)
  const codes = new Map(catalog.map(row => [row.code, row.kind]))
  for (const line of change.formula.ingredients) {
    if (line.code) {
      const kind = codes.get(line.code)
      const mass = line.unit === 'mg' || (line.mgPerUnit > 0 && line.conversion.trim())
      const matched = kind === 'packaging' ? line.unit === 'count' && !line.mgPerUnit : kind === 'ingredient' && mass
      if (!matched) throw new StudioError('Match packaging by count and ingredients by mass or reviewed conversion.', 409)
    }
    for (const pin of line.source) {
      const exists = state.drafts.some(row => row.formula.sku === pin.sku && row.revision === pin.revision)
      if (!exists) throw new StudioError('Choose a saved revision for every nested recipe.', 409)
    }
  }
}

export async function saveDraft(
  tx: Reader, state: State, siteId: string, actor: string, change: Edit, id: string, at: string,
) {
  const { formula, expected, reason, referenceId, legacyId, legacyRevision, parentTrialId } = change
  const prior = state.drafts.findLast(row => row.formula.sku === formula.sku)
  if ((prior?.revision ?? 0) !== expected) throw new StudioError('Draft changed. Compare the latest revision.', 409)
  await checkLegacy(tx, change, prior)
  await checkReference(tx, siteId, state, change)
  await checkIngredients(tx, state, change)
  checkPhotos(state, change)
  const source = { referenceId, legacyId, legacyRevision, parentTrialId }
  return { id, draft: { id, at, actor, formula, reason, revision: expected + 1, ...source } }
}
