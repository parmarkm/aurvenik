import { expiryDate, type BatchInput, type BatchPlan } from '../../shared/batches'
import type { MenuData } from '../../shared/products'
import type { Recipe } from '../../shared/recipes'
import { getBatches, getMenu, getRecipes } from '../api'
import { newId } from '../operation'

export type Suggestion = Omit<BatchInput, 'operationId'>
export type Draft = { productId: string; quantity: string; days: string }
export type Basis = { menu: MenuData; recipes: Recipe[]; today: string }
export type Snapshot = Pick<BatchPlan, 'name' | 'ingredients' | 'expiry' | 'yieldUnits' | 'packaging' | 'materialUse'> & Suggestion
export type Review = { input: BatchInput; details: Snapshot }
const stale = 'The date, menu or recipe changed. Close this window and refresh batches.'

export function available({ menu, recipes }: Basis) {
  const ids = new Set(recipes.map(recipe => recipe.productId))
  return menu.products.filter(product => product.active && (product.stockMode ?? 'batch') === 'batch' && ids.has(product.id))
}

export function snapshot(data: Basis, input: Suggestion): Snapshot {
  const product = available(data).find(p => p.id === input.productId)
  const recipe = data.recipes.find(r => r.productId === input.productId)
  if (!product || !recipe || recipe.revision !== input.recipeRevision ||
    data.menu.revision !== input.menuRevision || data.today !== input.manufactured) throw new Error(stale)
  return {
    ...input, name: product.name, ingredients: recipe.ingredients, yieldUnits: recipe.yieldUnits,
    packaging: recipe.packaging, expiry: expiryDate(data.today, input.days),
  }
}

function whole(value: string, last: number, unit: string) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > last) {
    throw new Error('Enter a whole number of ' + unit + ' from 1 to ' + last + '.')
  }
  return Number(value)
}

function prepare(data: Basis, { productId, quantity, days }: Draft): BatchInput {
  const recipe = data.recipes.find(r => r.productId === productId)
  if (!recipe) throw new Error('Select an item with a recipe.')
  return {
    operationId: newId(), productId, menuRevision: data.menu.revision, recipeRevision: recipe.revision,
    manufactured: data.today, quantity: whole(quantity, 999, 'packets'), days: whole(days, 365, 'days'),
  }
}

async function current() {
  try {
    const [menu, recipes, book] = await Promise.all([getMenu(), getRecipes(), getBatches()])
    return { menu, recipes, today: book.today }
  } catch {
    throw new Error('Could not check the date and recipe. Retry before saving.')
  }
}

export async function review(data: Basis, draft: Draft): Promise<Review> {
  const input = prepare(data, draft)
  return { input, details: snapshot(await current(), input) }
}

export function displayDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

export function planNumber(number: number) {
  return 'Plan #' + String(number).padStart(4, '0')
}
