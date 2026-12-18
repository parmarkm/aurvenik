import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { boolean, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { materialAlias, type MaterialItem } from '../../shared/materialCatalog'
import { materialProfileSchema, type MaterialProfileInput } from '../../shared/materialProfile'
import { MaterialError } from '../../shared/materials'
import { write } from './activity/context'
import { aliases } from './materialCatalogHistory'

type Reader = Pick<PgliteDatabase, 'select' | 'execute'>
type Load = (tx: Reader) => Promise<MaterialItem[]>
const conflict = (message: string) => new MaterialError(message, 409)

const profiles = pgTable('production_material_profiles', {
  operationId: text('operation_id').primaryKey(),
  code: text().notNull(),
  actor: text().notNull(),
  createdAt: text('created_at').notNull(),
  version: integer().notNull(),
  fingerprint: text().notNull(),
  changed: boolean().notNull(),
  item: jsonb().$type<MaterialItem>().notNull(),
})

export const createMaterialProfiles = sql`
  CREATE TABLE IF NOT EXISTS production_material_profiles (
    operation_id text PRIMARY KEY, code text NOT NULL, actor text NOT NULL, created_at text NOT NULL,
    version integer NOT NULL, changed boolean NOT NULL, fingerprint text NOT NULL, item jsonb NOT NULL,
    committed_version integer GENERATED ALWAYS AS (CASE WHEN changed THEN version END) STORED,
    UNIQUE (code, committed_version)
  )
`

export async function applyProfiles(tx: Reader, items: MaterialItem[]) {
  const result = await tx.execute<{ item: MaterialItem }>(sql`
    SELECT DISTINCT ON (code) item FROM production_material_profiles
    WHERE changed ORDER BY code, committed_version DESC
  `)
  const byCode = new Map(result.rows.map(({ item }) => [item.code, item]))
  return items.map(item => byCode.get(item.code) ?? item)
}

function replacement(current: MaterialItem, input: MaterialProfileInput): MaterialItem {
  const { version, hsn, gtin, reorderLevel } = input
  if ((current.version ?? 0) !== version) throw conflict('Material changed. Refresh and check its details.')
  if (current.hsn === hsn && current.gtin === gtin && current.reorderLevel === reorderLevel) return current
  const next = { ...current, version: version + 1 }
  if (hsn) next.hsn = hsn
  else delete next.hsn
  if (gtin) next.gtin = gtin
  else delete next.gtin
  if (reorderLevel !== undefined) next.reorderLevel = reorderLevel
  else delete next.reorderLevel
  return next
}

function checkedProfile(items: MaterialItem[], input: MaterialProfileInput) {
  const current = items.find(item => item.code === input.code)
  if (!current) throw new MaterialError('Select an existing material.', 400)
  const item = replacement(current, input)
  if (item.gtin && aliases(items.filter(row => row !== current)).has(materialAlias(item.gtin))) {
    throw conflict('Another material already uses that GTIN.')
  }
  return { item, changed: current !== item }
}

function replay(prior: typeof profiles.$inferSelect, actor: string, fingerprint: string) {
  if (prior.actor !== actor || prior.fingerprint !== fingerprint) {
    throw conflict('This profile request ID was already used for another change or operator.')
  }
  return prior.item
}

export function profileUpdater(db: PgliteDatabase, clock: () => Date, load: Load) {
  return async (input: MaterialProfileInput, actor: string) => {
    const parsed = materialProfileSchema.safeParse(input)
    if (!parsed.success || !actor.trim()) throw new MaterialError('Check the material profile and operator.', 400)
    const { code, operationId } = parsed.data
    const fingerprint = createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex')
    return write(db, async tx => {
      const [prior] = await tx.select().from(profiles).where(eq(profiles.operationId, operationId))
      if (prior) return replay(prior, actor, fingerprint)
      const { item, changed } = checkedProfile(await load(tx), parsed.data)
      await tx.insert(profiles).values({
        operationId, code, actor, createdAt: clock().toISOString(), fingerprint,
        item, changed, version: item.version ?? 0,
      })
      return item
    })
  }
}
