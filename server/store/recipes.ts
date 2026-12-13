import { createHash, randomUUID } from 'node:crypto'
import { desc, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { setIngredientMass } from '../../modules/recipes/set-ingredient-mass'
import type { MenuData } from '../../shared/products'
import {
  RecipeError, recipeEditSchema, validateRecipeChange, type Recipe, type RecipeEdit,
} from '../../shared/recipes'
import { readMenu } from './products'

const versions = pgTable('counter_recipe_history', {
  operationId: text('operation_id').primaryKey(),
  fingerprint: text('fingerprint').notNull(),
  productId: text('product_id').notNull(),
  revision: integer('revision').notNull(),
  ingredients: jsonb('ingredients').$type<Recipe['ingredients']>().notNull(),
})

const sample: Recipe = {
  productId: 'pineapple', revision: 1,
  ingredients: [
    { id: 'egg', name: 'Egg', grams: 250 },
    { id: 'flour', name: 'Flour', grams: 500 },
    { id: 'sugar', name: 'Sugar', grams: 200 },
    { id: 'butter', name: 'Butter', grams: 180 },
    { id: 'pineapple', name: 'Pineapple', grams: 300 },
  ],
}

export async function createRecipes(db: PgliteDatabase) {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS counter_recipe_history (
      operation_id text PRIMARY KEY,
      fingerprint text NOT NULL,
      product_id text NOT NULL,
      revision integer NOT NULL CHECK (revision > 0),
      ingredients jsonb NOT NULL,
      UNIQUE (product_id, revision)
    )
  `)
  const menu = await readMenu(db)
  if (!menu.products.some(item => item.id === sample.productId && item.name === 'Pineapple Cake')) return
  await db.insert(versions).values({
    ...sample, operationId: 'seed:pineapple', fingerprint: '',
  }).onConflictDoNothing()
}

function recipe({ productId, revision, ingredients }: typeof versions.$inferSelect): Recipe {
  return { productId, revision, ingredients }
}

async function list(db: PgliteDatabase) {
  const rows = await db.selectDistinctOn([versions.productId]).from(versions)
    .orderBy(versions.productId, desc(versions.revision))
  return rows.map(recipe)
}

function checkProduct(menu: MenuData, edit: RecipeEdit) {
  if (menu.revision !== edit.menuRevision) {
    throw new RecipeError('The menu changed. Refresh it and review the recipe.', 409)
  }
  const product = menu.products.find(item => item.id === edit.productId)
  if (!product) throw new RecipeError('Choose an existing menu item.', 400)
  if (!product.active) throw new RecipeError('Restore this item before editing its recipe.', 409)
}

function nextVersion(edit: RecipeEdit, current?: Recipe): Recipe {
  if (edit.revision !== (current?.revision ?? 0)) {
    throw new RecipeError('The recipe changed. Review the latest quantities and try again.', 409)
  }
  const { productId, change } = edit
  validateRecipeChange(current, change)
  const ingredients = change.action === 'create'
    ? change.ingredients.map(line => ({ ...line, id: randomUUID() }))
    : (current?.ingredients ?? []).map(line => line.id === change.ingredientId
      ? setIngredientMass(line, change.grams) : line)
  return { productId, ingredients, revision: edit.revision + 1 }
}

function replay(prior: typeof versions.$inferSelect, fingerprint: string) {
  if (prior.fingerprint !== fingerprint) throw new RecipeError('This change ID was already used.', 409)
  return recipe(prior)
}

async function save(db: PgliteDatabase, input: RecipeEdit) {
  const parsed = recipeEditSchema.safeParse(input)
  if (!parsed.success) throw new RecipeError('Check the ingredient names and quantities in grams.', 400)
  const edit = parsed.data
  const { operationId } = edit
  const fingerprint = createHash('sha256').update(JSON.stringify(edit)).digest('hex')
  // PGlite serializes transactions. Replay the approved version before looking
  // at the latest menu or recipe, even when the product has since been archived.
  return db.transaction(async tx => {
    const [prior] = await tx.select().from(versions).where(eq(versions.operationId, operationId))
    if (prior) return replay(prior, fingerprint)
    checkProduct(await readMenu(tx), edit)
    const [previous] = await tx.select().from(versions)
      .where(eq(versions.productId, edit.productId)).orderBy(desc(versions.revision)).limit(1)
    const next = nextVersion(edit, previous)
    await tx.insert(versions).values({ ...next, operationId, fingerprint })
    return next
  })
}

export function recipeStore(db: PgliteDatabase) {
  return {
    list: () => list(db),
    save: (edit: RecipeEdit) => save(db, edit),
  }
}
