import { approvalService, eligibility } from './recipes/approval'
import { initializeClearance } from './recipes/approvalRows'
import { readMaterialCatalog } from './materialCatalog'
import { findMaterial, looksLikeMaterialCode } from '../../shared/materialCatalog'
import { materialKey } from '../../shared/materials'
import { write } from './activity/context'
import { checkMaterialNames } from './materialCatalogNames'
import { createHash, randomUUID } from 'node:crypto'
import { appendRecipe, findRecipeEdit, initializeRecipes, readRecipe, readRecipes, seedRecipe } from './recipeRows'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { setIngredientMass } from '../../modules/recipes/set-ingredient-mass'
import type { MenuData } from '../../shared/products'
import {
  RecipeError, recipeEditSchema, validateRecipeChange, type Recipe, type RecipeEdit,
} from '../../shared/recipes'
import { readMenu } from './products'

export { readRecipe, readRecipes } from './recipeRows'

const cake: Recipe = {
  productId: 'pineapple', revision: 1, yieldUnits: 1,
  ingredients: [
    { id: 'egg', name: 'Egg', grams: 250 },
    { id: 'flour', name: 'Flour', grams: 500 },
    { id: 'sugar', name: 'Sugar', grams: 200 },
    { id: 'butter', name: 'Butter', grams: 180 },
    { id: 'pineapple', name: 'Pineapple', grams: 300 },
  ],
}

const bread: Recipe = {
  productId: 'bread', revision: 1, yieldUnits: 1,
  ingredients: [
    { id: 'sample-bread-flour', name: 'Wheat flour', grams: 500 },
    { id: 'sample-bread-water', name: 'Water', grams: 350 },
    { id: 'sample-bread-starter', name: 'Sourdough starter', grams: 100 },
    { id: 'sample-bread-salt', name: 'Salt', grams: 10 },
  ],
}

const cappuccino: Recipe = {
  productId: 'coffee', revision: 1, yieldUnits: 1,
  ingredients: [
    { id: 'sample-coffee-beans', name: 'Coffee beans', grams: 18 },
    { id: 'sample-coffee-milk', name: 'Milk', grams: 120 },
  ],
}

async function seed(db: PgliteDatabase, menu: MenuData, sample: Recipe, name: string) {
  if (!menu.products.some(item => item.active && item.id === sample.productId && item.name === name)) return
  // A custom recipe already owns revision 1. Never replace its ingredients.
  await seedRecipe(db, sample)
}

export async function createRecipes(db: PgliteDatabase, withCafeRecipe = false) {
  await initializeRecipes(db)
  await initializeClearance(db)
  const menu = await readMenu(db)
  await seed(db, menu, cake, 'Pineapple Cake')
  await seed(db, menu, bread, 'Sourdough Loaf')
  if (withCafeRecipe) await seed(db, menu, cappuccino, 'Cappuccino')
}

function checkProduct(menu: MenuData, edit: RecipeEdit) {
  if (menu.revision !== edit.menuRevision) {
    throw new RecipeError('The menu changed. Refresh it and review the recipe.', 409)
  }
  const product = menu.products.find(item => item.id === edit.productId)
  if (!product) throw new RecipeError('Choose an existing menu item.', 400)
  if (product.stockMode === 'purchased') throw new RecipeError('Resale items use purchased stock. Choose a prepared product.', 400)
  if (!product.active) throw new RecipeError('Restore this item before editing its recipe.', 409)
}

function nextVersion(edit: RecipeEdit, current?: Recipe): Recipe {
  if (edit.revision !== (current?.revision ?? 0)) {
    throw new RecipeError('The recipe changed. Review the latest quantities and try again.', 409)
  }
  const { productId, change } = edit
  validateRecipeChange(current, change)
  if (change.action === 'yield' && current) {
    return { ...current, revision: edit.revision + 1, yieldUnits: change.units }
  }
  if (change.action === 'packaging' && current) {
    return { ...current, revision: edit.revision + 1, packaging: change.packaging }
  }
  const ingredients = change.action === 'create'
    ? change.ingredients.map(line => ({ ...line, id: randomUUID() }))
    : (current?.ingredients ?? []).map(line => change.action === 'set' && line.id === change.ingredientId
      ? setIngredientMass(line, change.grams) : line)
  const yieldUnits = change.action === 'create' ? change.yieldUnits : current?.yieldUnits
  return { ...current, productId, ingredients, revision: edit.revision + 1, ...(yieldUnits && { yieldUnits }) }
}

function replay(prior: { fingerprint: string; saved: Recipe }, fingerprint: string) {
  if (prior.fingerprint !== fingerprint) throw new RecipeError('This change ID was already used.', 409)
  return prior.saved
}

function materialNames(change: RecipeEdit['change']) {
  if (change.action === 'create') return change.ingredients.map(({ name }) => ({ name, kind: 'ingredient' as const }))
  if (change.action === 'packaging') return change.packaging.map(({ name }) => ({ name, kind: 'packaging' as const }))
  return []
}

async function save(db: PgliteDatabase, input: RecipeEdit) {
  const parsed = recipeEditSchema.safeParse(input)
  if (!parsed.success) throw new RecipeError('Check recipe names and quantities.', 400)
  const edit = parsed.data
  const { operationId } = edit
  const fingerprint = createHash('sha256').update(JSON.stringify(edit)).digest('hex')
  // PGlite serializes transactions. Replay the approved version before looking
  // at the latest menu or recipe, even when the product has since been archived.
  return write(db, async tx => {
    const prior = await findRecipeEdit(tx, operationId)
    if (prior) return replay(prior, fingerprint)
    checkProduct(await readMenu(tx), edit)
    const next = nextVersion(edit, await readRecipe(tx, edit.productId))
    await checkMaterialNames(tx, materialNames(edit.change))
    await appendRecipe(tx, { ...next, operationId, fingerprint })
    return next
  })
}

async function validMaterials(tx: Parameters<typeof readMaterialCatalog>[0], recipe: Recipe) {
  const items = await readMaterialCatalog(tx)
  const matches = (kind: 'ingredient' | 'packaging', name: string) => {
    const item = findMaterial(items, kind, name)
    return !!item && materialKey(item.name) === materialKey(name)
      && !(item.source === 'existing' && looksLikeMaterialCode(name))
  }
  return recipe.ingredients.every(line => matches('ingredient', line.name)) &&
    (recipe.packaging ?? []).every(line => matches('packaging', line.name))
}

export async function readSaleRequirements(
  tx: Parameters<typeof readMaterialCatalog>[0], product: MenuData['products'][number],
) {
  const recipe = await readRecipe(tx, product.id)
  if (!recipe) return 'NO_RECIPE' as const
  const decision = await eligibility(tx, product, recipe, validMaterials)
  return typeof decision === 'string' ? decision : { recipe, decision }
}

export function recipeStore(db: PgliteDatabase, clock: () => Date = () => new Date()) {
  return {
    ...approvalService(db, { clock, menu: readMenu, recipe: readRecipe, validMaterials }),
    list: () => readRecipes(db),
    save: (edit: RecipeEdit) => save(db, edit),
  }
}
