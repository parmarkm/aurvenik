import { yieldUnitsSchema } from '../../shared/recipeYield'
import type { MenuProduct } from '../../shared/products'
import { recipeChangeSchema, validateRecipeChange, type Ingredient, type PackagingLine, type Recipe, type RecipeEdit } from '../../shared/recipes'
import { newId } from '../operation'

export type Card = { product: MenuProduct; recipe?: Recipe }
export type Proposal = Omit<RecipeEdit, 'operationId'>
type Line = { name: string; grams: string }
type PackagingDraft = { action: 'packaging'; lines: { name: string; units: string }[] }
type Draft = PackagingDraft
  | { action: 'create'; units: string; lines: Line[] }
  | { action: 'set'; line: Ingredient; grams: string }
  | { action: 'yield'; units: string }
export type Editor = Card & { menuRevision: number; ai: boolean; draft: Draft }
export type Fields = { draft: Draft; update: (draft: Draft) => void }

export function manual(card: Card, menuRevision: number, line?: Ingredient): Editor {
  const draft: Draft = line ? { action: 'set', line, grams: '' } :
    { action: 'create', units: '1', lines: [{ name: '', grams: '' }] }
  return { ...card, menuRevision, ai: false, draft }
}

export function manualYield(card: Card, menuRevision: number): Editor {
  return { ...card, menuRevision, ai: false, draft: { action: 'yield', units: String(card.recipe?.yieldUnits ?? '') } }
}

function packagingDraft(packaging: PackagingLine[]): PackagingDraft {
  const lines = packaging.map(({ name, units }) => ({ name, units: String(units) }))
  return { action: 'packaging', lines }
}

export function manualPackaging(card: Card, menuRevision: number): Editor {
  const lines = card.recipe?.packaging
  const draft = packagingDraft(lines?.length ? lines : [{ name: '', units: 1 }])
  return { ...card, menuRevision, ai: false, draft }
}

export function suggested(cards: Card[], menuRevision: number, proposal: Proposal): Editor {
  const card = cards.find(entry => entry.product.id === proposal.productId)
  if (!card || menuRevision !== proposal.menuRevision || (card.recipe?.revision ?? 0) !== proposal.revision) {
    throw new Error('The menu or recipe changed. Refresh recipes and ask again.')
  }
  const change = recipeChangeSchema.parse(proposal.change)
  validateRecipeChange(card.recipe, change)
  if (change.action === 'packaging') return { ...card, menuRevision, ai: true, draft: packagingDraft(change.packaging) }
  if (change.action === 'create') {
    const lines = change.ingredients.map(({ name, grams }) => ({ name, grams: String(grams) }))
    return { ...card, menuRevision, ai: true, draft: { action: 'create', units: String(change.yieldUnits ?? 1), lines } }
  }
  if (change.action === 'yield') return { ...card, menuRevision, ai: true, draft: { action: 'yield', units: String(change.units) } }
  const line = card.recipe?.ingredients.find(item => item.id === change.ingredientId)
  if (!line) throw new Error('Refresh the recipe and choose an ingredient.')
  return { ...card, menuRevision, ai: true, draft: { action: 'set', line, grams: String(change.grams) } }
}

function grams(value: string) {
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 1_000_000) {
    throw new Error('Use whole grams from 1 to 10,00,000.')
  }
  return Number(value)
}

function readPackaging({ lines }: PackagingDraft) {
  const packaging = lines.map(({ name, units }) => {
    if (!name.trim()) throw new Error('Name every packaging material or remove the empty row.')
    if (!/^\d+$/.test(units) || Number(units) < 1 || Number(units) > 999) {
      throw new Error('Use whole packaging quantities from 1 to 999.')
    }
    return { name, units: Number(units) }
  })
  return { action: 'packaging', packaging }
}

function readYield(text: string) {
  const units = yieldUnitsSchema.safeParse(/^\d+$/.test(text) ? Number(text) : 0)
  if (!units.success) throw new Error('Enter 1 to 999 whole finished units per recipe.')
  return units.data
}

function readChange(draft: Draft) {
  if (draft.action === 'packaging') return readPackaging(draft)
  if (draft.action === 'yield') return { action: 'yield', units: readYield(draft.units) }
  if (draft.action === 'set') {
    return { action: 'set', ingredientId: draft.line.id, expectedGrams: draft.line.grams, grams: grams(draft.grams) }
  }
  if (draft.lines.some(line => !line.name.trim())) throw new Error('Name every ingredient.')
  return {
    action: 'create', yieldUnits: readYield(draft.units),
    ingredients: draft.lines.map(line => ({ name: line.name, grams: grams(line.grams) })),
  }
}

export function review({ product, recipe, menuRevision }: Editor, draft: Draft): RecipeEdit {
  const parsed = recipeChangeSchema.safeParse(readChange(draft))
  if (!parsed.success) throw new Error(parsed.error.issues[0].message)
  validateRecipeChange(recipe, parsed.data)
  return { operationId: newId(), productId: product.id, revision: recipe?.revision ?? 0, menuRevision, change: parsed.data }
}
