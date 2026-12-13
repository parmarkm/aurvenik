import { yieldUnitsSchema } from './recipeYield'
import { z } from 'zod'
import { menuKey as ingredientKey, menuProductSchema } from './products'

export { ingredientKey }

export class RecipeError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409) {
    super(message)
  }
}

export const gramsSchema = z.int().min(1).max(1_000_000)

export const ingredientInputSchema = z.strictObject({
  name: menuProductSchema.shape.name
    .regex(/^[^\p{Cs}]+$/u, 'Check the ingredient name.')
    .regex(/[\p{L}\p{N}]/u, 'Enter an ingredient name.'),
  grams: gramsSchema,
})

export type Ingredient = z.infer<typeof ingredientInputSchema> & { id: string }
export type Recipe = { productId: string; revision: number; ingredients: Ingredient[]; yieldUnits?: number }

export const ingredientListSchema = z.array(ingredientInputSchema).min(1).max(40).refine(
  ingredients => new Set(ingredients.map(line => ingredientKey(line.name))).size === ingredients.length,
  'Use one line per ingredient.',
)

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)

export const recipeChangeSchema = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), ingredients: ingredientListSchema }),
  z.strictObject({ action: z.literal('yield'), units: yieldUnitsSchema }),
  z.strictObject({
    action: z.literal('set'),
    ingredientId: id,
    expectedGrams: gramsSchema,
    grams: gramsSchema,
  }),
])

export const recipeEditSchema = z.strictObject({
  operationId: z.uuid(),
  productId: id,
  menuRevision: z.int().min(0),
  revision: z.int().min(0),
  change: recipeChangeSchema,
})

export type RecipeEdit = z.infer<typeof recipeEditSchema>

export function validateRecipeChange(current: Recipe | undefined, change: RecipeEdit['change']) {
  if (change.action === 'create') {
    if (current) throw new RecipeError('This item already has a recipe. Edit its ingredients instead.', 409)
    return
  }
  if (change.action === 'yield') {
    if (!current) throw new RecipeError('Save the recipe before setting its yield.', 400)
    if (current.yieldUnits === change.units) throw new RecipeError('The recipe already has that yield.', 400)
    return
  }
  const line = current?.ingredients.find(ingredient => ingredient.id === change.ingredientId)
  if (!line) throw new RecipeError('Choose an ingredient in this recipe.', 400)
  if (line.grams !== change.expectedGrams) {
    throw new RecipeError('The current quantity differs. Review the recipe before saving.', 409)
  }
  if (line.grams === change.grams) throw new RecipeError('This ingredient already has that quantity.', 400)
}
