import { desc, eq, inArray, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Recipe } from '../../shared/recipes'

const versions = pgTable('counter_recipe_history', {
  operationId: text('operation_id').primaryKey(),
  fingerprint: text('fingerprint').notNull(),
  productId: text('product_id').notNull(),
  revision: integer('revision').notNull(),
  yieldUnits: integer('yield_units'),
  packaging: jsonb('packaging').$type<NonNullable<Recipe['packaging']>>(),
  ingredients: jsonb('ingredients').$type<Recipe['ingredients']>().notNull(),
})

export const recipeMaterials = sql`SELECT ingredients, packaging FROM ${versions}`

export async function initializeRecipes(db: PgliteDatabase) {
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
  await db.execute(sql`ALTER TABLE counter_recipe_history ADD COLUMN IF NOT EXISTS yield_units integer CHECK (yield_units BETWEEN 1 AND 999)`)
  await db.execute(sql`ALTER TABLE counter_recipe_history ADD COLUMN IF NOT EXISTS packaging jsonb`)
}

function recipe({ productId, revision, ingredients, yieldUnits, packaging }: typeof versions.$inferSelect): Recipe {
  return { productId, revision, ingredients, ...(yieldUnits && { yieldUnits }), ...(packaging && { packaging }) }
}

export async function readRecipe(db: Pick<PgliteDatabase, 'select'>, productId: string) {
  const [row] = await db.select().from(versions)
    .where(eq(versions.productId, productId)).orderBy(desc(versions.revision)).limit(1)
  return row ? recipe(row) : undefined
}

export async function readRecipes(db: Pick<PgliteDatabase, 'selectDistinctOn'>, ids?: string[]) {
  const rows = await db.selectDistinctOn([versions.productId]).from(versions)
    .where(ids ? inArray(versions.productId, ids) : undefined)
    .orderBy(versions.productId, desc(versions.revision))
  return rows.map(recipe)
}


export async function findRecipeEdit(tx: Pick<PgliteDatabase, 'select'>, operationId: string) {
  const [row] = await tx.select().from(versions).where(eq(versions.operationId, operationId))
  return row && { fingerprint: row.fingerprint, saved: recipe(row) }
}

export async function seedRecipe(
  db: Pick<PgliteDatabase, 'insert'>, sample: Recipe,
) {
  await db.insert(versions).values({
    ...sample, operationId: 'seed:' + sample.productId, fingerprint: '',
  }).onConflictDoNothing()
}

export async function appendRecipe(tx: Pick<PgliteDatabase, 'insert'>, entry: typeof versions.$inferInsert) {
  await tx.insert(versions).values(entry)
}
