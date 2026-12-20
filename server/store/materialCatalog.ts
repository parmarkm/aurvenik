import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { starterMaterials } from '../../modules/materials/seed/index'
import { materialAlias, newMaterialSchema, type MaterialItem, type NewMaterial } from '../../shared/materialCatalog'
import { MaterialError } from '../../shared/materials'
import { write } from './activity/context'
import { identity } from './inventoryBalances'
import { applyProfiles, profileUpdater, withMaterialDetails } from './materialCatalogProfiles'
export { createMaterialProfiles } from './materialCatalogProfiles'
import { aliases, existingMaterials, referencedMaterials } from './materialCatalogHistory'

type Reader = Pick<PgliteDatabase, 'select' | 'execute'>
type Entry = typeof catalog.$inferSelect
type Clock = () => Date
const conflict = (message: string) => new MaterialError(message, 409)

const catalog = pgTable('production_material_catalog', {
  operationId: text('operation_id').primaryKey(),
  actor: text().notNull(),
  createdAt: text('created_at').notNull(),
  fingerprint: text().notNull(),
  code: text().unique().notNull(),
  identity: text().unique().notNull(),
  item: jsonb().$type<MaterialItem>().notNull(),
})

export const createMaterialCatalog = sql`
  CREATE TABLE IF NOT EXISTS production_material_catalog (
    operation_id text PRIMARY KEY, actor text NOT NULL, created_at text NOT NULL, fingerprint text NOT NULL,
    code text NOT NULL UNIQUE, identity text NOT NULL UNIQUE, item jsonb NOT NULL
  )
`

export async function readMaterialCatalog(tx: Reader): Promise<MaterialItem[]> {
  const rows = await tx.select({ item: catalog.item }).from(catalog).orderBy(catalog.code)
  const items: MaterialItem[] = starterMaterials.map(item => ({ ...item, source: 'starter' }))
  for (const { item } of rows) items.push(item)
  const references = await referencedMaterials(tx)
  return applyProfiles(tx, items.concat(existingMaterials(items, references)))
}

function nextCode(taken: Set<string>) {
  let sequence = 1
  while (true) {
    const code = 'MAT-' + String(sequence++).padStart(4, '0')
    if (!taken.has(materialAlias(code))) return code
  }
}

function checkName(items: MaterialItem[], input: NewMaterial) {
  const key = identity(input)
  if (items.some(item => identity(item) === key)) {
    throw conflict('This material already exists. Select it from the catalogue.')
  }
  const name = materialAlias(input.name)
  if (items.some(item => materialAlias(item.code) === name || (item.gtin && materialAlias(item.gtin) === name))) {
    throw conflict('This name is another material’s code or GTIN. Choose a different name.')
  }
}

function createItem(items: MaterialItem[], input: NewMaterial): MaterialItem {
  checkName(items, input)
  const taken = aliases(items)
  const { name, kind, category, gtin } = input
  if (gtin && taken.has(materialAlias(gtin))) throw conflict('Another material already uses that GTIN.')
  const code = input.code ?? nextCode(taken)
  if (taken.has(materialAlias(code))) throw conflict('Another material already uses that code.')
  return withMaterialDetails({ kind, name, category, code, source: 'custom' }, input)
}

function replay(prior: Entry, actor: string, fingerprint: string) {
  if (prior.actor !== actor || prior.fingerprint !== fingerprint) {
    throw conflict('This request ID was already used for another material or operator.')
  }
  return prior.item
}

async function add(db: PgliteDatabase, clock: Clock, draft: NewMaterial, actor: string) {
  const parsed = newMaterialSchema.safeParse(draft)
  if (!parsed.success || !actor.trim()) throw new MaterialError('Check the material details and operator.', 400)
  const input = parsed.data
  const { operationId } = input
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex')
  return write(db, async tx => {
    const [prior] = await tx.select().from(catalog).where(eq(catalog.operationId, operationId))
    if (prior) return replay(prior, actor, fingerprint)
    const item = createItem(await readMaterialCatalog(tx), input)
    await tx.insert(catalog).values({
      operationId, actor, createdAt: clock().toISOString(), fingerprint,
      identity: identity(item), code: item.code, item,
    })
    return item
  })
}

export function materialCatalogStore(db: PgliteDatabase, clock: Clock) {
  return {
    read: () => db.transaction(readMaterialCatalog),
    update: profileUpdater(db, clock, readMaterialCatalog),
    add: (input: NewMaterial, actor: string) => add(db, clock, input, actor),
  }
}

export async function hasMaterialCatalog(tx: Pick<PgliteDatabase, 'execute'>) {
  const catalog = await tx.execute(sql`SELECT to_regclass('production_material_catalog') AS installed`)
  return !!catalog.rows[0]?.installed
}
