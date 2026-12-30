import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { MenuData, MenuProduct } from '../../../shared/products'
import { DirectoryError } from '../../../shared/directory'
import { hasStaffPermission } from '../../../shared/staff'
import { RecipeError, ingredientListSchema, recipeChangeSchema, type Recipe } from '../../../shared/recipes'
import {
  saleDecisionSchema, saleReviewSchema, type SaleApproval, type SaleDecision, type SaleRecord, type SaleReview,
} from '../../../shared/recipes/approval'
import type { SaleReviewer } from '../../ports/production'
import { write } from '../activity/context'
import { history, installationId, previous, record } from './approvalRows'

type Tx = Parameters<Parameters<PgliteDatabase['transaction']>[0]>[0]
type Reader = Pick<PgliteDatabase, 'select' | 'execute'>
type Sources = {
  clock: () => Date
  menu: (tx: Tx) => Promise<MenuData>
  recipe: (tx: Tx, productId: string) => Promise<Recipe | undefined>
  validMaterials: (tx: Tx, recipe: Recipe) => Promise<boolean>
}
const conflict = () => new RecipeError('The review changed. Refresh recipes and check the latest decision.', 409)

function authorize(actor: SaleReviewer, decide = false) {
  if (!actor.current() || !hasStaffPermission(actor.role, decide ? 'admin' : 'production')) {
    throw new DirectoryError('Sign in with the required recipe permission.', 403)
  }
}

async function issue<T>(tx: T, product: MenuProduct, recipe: Recipe, sources: { validMaterials: (tx: T, recipe: Recipe) => Promise<boolean> }) {
  if (!product.active || product.stockMode !== 'made-to-order') return 'Choose an active made-to-order item for approval.'
  const lines = recipe.ingredients.map(({ name, grams }) => ({ name, grams }))
  if (!ingredientListSchema.safeParse(lines).success || recipe.ingredients.some(i => !i.id) ||
    new Set(recipe.ingredients.map(i => i.id)).size !== lines.length) return 'Check the measured ingredients.'
  if (!recipeChangeSchema.safeParse({ action: 'yield', units: recipe.yieldUnits }).success) return 'Set a yield of 1 to 999 units.'
  if (!recipeChangeSchema.safeParse({ action: 'packaging', packaging: recipe.packaging ?? [] }).success) {
    return 'Check the packaging quantities.'
  }
  if (!await sources.validMaterials(tx, recipe)) return 'Check the ingredient and packaging identities in Inventory.'
}

// A sale reads only the current evidence through Recipes, inside its existing transaction.
export async function eligibility(tx: Reader, product: MenuProduct, recipe: Recipe, validMaterials: (tx: Reader, recipe: Recipe) => Promise<boolean>) {
  if (!recipeChangeSchema.safeParse({ action: 'yield', units: recipe.yieldUnits }).success) return 'INVALID_YIELD' as const
  if (!recipeChangeSchema.safeParse({ action: 'packaging', packaging: recipe.packaging ?? [] }).success) {
    return 'PACKAGING_UNRESOLVED' as const
  }
  if (await issue(tx, product, recipe, { validMaterials })) return 'MATERIAL_UNMAPPED' as const
  const [last] = await history(tx, product.id)
  if (!last || last.target !== 'approved' || last.recipeRevision !== recipe.revision ||
    last.productId !== product.id || last.installationId !== await installationId(tx)) return 'REVIEW_REQUIRED' as const
  if (last.packaging !== (recipe.packaging?.length ? 'tracked' : 'none')) return 'PACKAGING_UNRESOLVED' as const
  const { installationId: scope, decisionRevision, operationId } = last
  return { installationId: scope, decisionRevision, operationId }
}

async function review(tx: Tx, query: SaleReview, sources: Sources): Promise<SaleApproval> {
  const data = await sources.menu(tx)
  const product = data.products.find(p => p.id === query.productId)
  const recipe = await sources.recipe(tx, query.productId)
  if (!product || !recipe) throw new RecipeError('Select an item with a saved recipe.', 400)
  if (data.revision !== query.menuRevision || recipe.revision !== query.recipeRevision) throw conflict()
  const entries = await history(tx, product.id)
  const last = entries[0]
  const scope = await installationId(tx)
  if (last && last.installationId !== scope) throw conflict()
  const problem = await issue(tx, product, recipe, sources)
  const changed = last && (last.recipeRevision !== recipe.revision || (last.target === 'approved' && !!problem))
  return {
    version: 1, installationId: scope, name: product.name, productId: product.id,
    recipe, recipeRevision: recipe.revision, menuRevision: data.revision, history: entries,
    decisionRevision: last?.decisionRevision ?? 0, state: changed ? 'stale' : last?.target ?? 'pending',
    ...(problem && { issue: problem }),
  }
}

function decide(view: SaleApproval, input: SaleDecision, actor: string, clock: Sources['clock']): SaleRecord {
  if (view.installationId !== input.installationId || input.decisionRevision !== view.decisionRevision) throw conflict()
  const last = view.history[0]
  const packaging = view.recipe.packaging?.length ? 'tracked' : 'none'
  if (input.target === 'approved') {
    if (view.issue) throw new RecipeError(view.issue, 409)
    if (input.packaging !== packaging) throw new RecipeError('Confirm the displayed packaging choice.', 400)
  } else if (!last || last.recipeRevision !== input.recipeRevision) throw conflict()
  if (view.state === input.target) return last
  return {
    version: 1, installationId: view.installationId, operationId: input.operationId,
    productId: view.productId, recipeRevision: view.recipeRevision, menuRevision: view.menuRevision,
    decisionRevision: view.decisionRevision + 1, target: input.target, actor, at: clock().toISOString(),
    packaging, ...(input.target === 'revoked' && { reason: input.reason }),
  }
}

async function inspect(db: PgliteDatabase, sources: Sources, input: SaleReview, actor: SaleReviewer) {
  authorize(actor)
  const parsed = saleReviewSchema.safeParse(input)
  if (!parsed.success) throw new RecipeError('Check the recipe review details.', 400)
  return db.transaction(async tx => {
    const result = await review(tx, parsed.data, sources)
    authorize(actor)
    return result
  })
}

async function setApproval(db: PgliteDatabase, sources: Sources, command: SaleDecision, actor: SaleReviewer) {
  authorize(actor, true)
  const parsed = saleDecisionSchema.safeParse(command)
  if (!parsed.success) throw new RecipeError('Confirm the recipe, packaging or withdrawal reason.', 400)
  const input = parsed.data
  const fingerprint = createHash('sha256').update(JSON.stringify([actor.username, input])).digest('hex')
  return write(db, async tx => {
    authorize(actor, true)
    const prior = await previous(tx, input.operationId)
    if (prior) {
      if (prior.fingerprint !== fingerprint) throw conflict()
      authorize(actor, true)
      return prior.result
    }
    const result = decide(await review(tx, input, sources), input, actor.username, sources.clock)
    await record(tx, input.operationId, fingerprint, result)
    authorize(actor, true)
    return result
  })
}

export function approvalService(db: PgliteDatabase, sources: Sources) {
  return {
    readSaleRecipeApproval: (query: SaleReview, actor: SaleReviewer) => inspect(db, sources, query, actor),
    setSaleRecipeApproval: (input: SaleDecision, actor: SaleReviewer) => setApproval(db, sources, input, actor),
  }
}
