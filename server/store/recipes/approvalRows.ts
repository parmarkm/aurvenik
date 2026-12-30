import { randomUUID } from 'node:crypto'
import { desc, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, primaryKey, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { SaleRecord } from '../../../shared/recipes/approval'

type Tx = Parameters<Parameters<PgliteDatabase['transaction']>[0]>[0]
const installation = pgTable('recipe_sale_installation', {
  marker: integer().primaryKey(),
  identity: text().notNull(),
})
const decisions = pgTable('recipe_sale_decisions', {
  product: text().notNull(),
  revision: integer().notNull(),
  entry: jsonb().$type<SaleRecord>().notNull(),
}, t => [primaryKey({ columns: [t.product, t.revision] })])
const commands = pgTable('recipe_sale_commands', {
  operation: text().primaryKey(),
  fingerprint: text().notNull(),
  result: jsonb().$type<SaleRecord>().notNull(),
})

export async function initializeClearance(db: PgliteDatabase) {
  await db.transaction(async tx => {
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS recipe_sale_installation (
      marker integer PRIMARY KEY CHECK (marker = 1), identity text NOT NULL
    )`)
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS recipe_sale_decisions (
      product text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
      entry jsonb NOT NULL, PRIMARY KEY (product, revision)
    )`)
    await tx.execute(sql`CREATE TABLE IF NOT EXISTS recipe_sale_commands (
      operation text PRIMARY KEY, fingerprint text NOT NULL, result jsonb NOT NULL
    )`)
    await tx.insert(installation).values({ marker: 1, identity: randomUUID() }).onConflictDoNothing()
  })
}

export async function installationId(tx: Pick<Tx, 'select'>) {
  const [row] = await tx.select().from(installation)
  return row.identity
}

export async function history(tx: Pick<Tx, 'select'>, product: string) {
  const rows = await tx.select().from(decisions).where(eq(decisions.product, product)).orderBy(desc(decisions.revision))
  return rows.map(row => row.entry)
}

export async function previous(tx: Tx, id: string) {
  const [row] = await tx.select().from(commands).where(eq(commands.operation, id))
  return row
}

export async function record(tx: Tx, operation: string, fingerprint: string, result: SaleRecord) {
  if (result.operationId === operation) {
    await tx.insert(decisions).values({ product: result.productId, revision: result.decisionRevision, entry: result })
  }
  await tx.insert(commands).values({ operation, fingerprint, result })
}
