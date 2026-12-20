import { and, eq, inArray, sql } from 'drizzle-orm'
import { pgTable, text } from 'drizzle-orm/pg-core'
import type { Reference, ReferenceGuide, ReferenceVariant } from '../../../shared/reference'
import type { ReferenceCard } from '../../../shared/studio'
import type { ParsedReference } from '../reference'
import { storeAsset } from './assets'
import { denied, type Reader, type Writer } from './scope'

// Keep one private manual per digest. Only confirmed variants and their guides
// enter the catalogue. A card always points at its original edition and SKU set.
const sources = pgTable('studio_sources', {
  siteId: text('site_id').notNull(),
  digest: text().notNull(),
  name: text().notNull(),
  content: text().notNull(),
})

export const createSources = sql`
  CREATE TABLE IF NOT EXISTS studio_sources (
    site_id text NOT NULL, digest text NOT NULL, name text NOT NULL, content text NOT NULL,
    PRIMARY KEY (site_id, digest, name)
  )
`

function source(siteId: string, digest: string) {
  return and(eq(sources.siteId, siteId), eq(sources.digest, digest))
}

export async function storeSource(tx: Writer, siteId: string, parsed: ParsedReference, skus: string[]) {
  const { variants, assets, guides, ...manual } = parsed
  const selected = variants.filter(row => skus.includes(row.sku))
  const products = new Set(selected.map(row => row.productId))
  const needed = new Set([manual.pdf])
  async function save(name: string, value: unknown) {
    const row = { siteId, digest: manual.digest, name, content: JSON.stringify(value) }
    await tx.insert(sources).values(row).onConflictDoNothing()
  }
  await save('manual', manual)
  for (const variant of selected) await save('sku/' + variant.sku, variant)
  for (const guide of guides.filter(row => products.has(row.productId))) {
    await save('guide/' + guide.productId, guide)
    needed.add(guide.cover)
    needed.add(guide.designSheet)
  }
  for (const asset of assets) {
    if (needed.has(asset.digest)) await storeAsset(tx, siteId, asset.mimeType, asset.bytes)
  }
}

async function readParts<T>(tx: Reader, siteId: string, digest: string, names: string[]) {
  const rows = await tx.select({ content: sources.content, name: sources.name }).from(sources)
    .where(and(source(siteId, digest), inArray(sources.name, names)))
  const parts = new Map(rows.map(row => [row.name, JSON.parse(row.content) as T]))
  return names.map(name => parts.get(name) ?? denied())
}

export function variantsAt(tx: Reader, siteId: string, card: ReferenceCard) {
  return readParts<ReferenceVariant>(tx, siteId, card.digest, card.skus.map(sku => 'sku/' + sku))
}

export async function readReference(tx: Reader, siteId: string, card: ReferenceCard): Promise<Reference> {
  const variants = await variantsAt(tx, siteId, card)
  const names = [...new Set(variants.map(row => 'guide/' + row.productId))]
  const guides = await readParts<ReferenceGuide>(tx, siteId, card.digest, names)
  const [manual] = await readParts<Omit<Reference, 'variants' | 'guides'>>(tx, siteId, card.digest, ['manual'])
  return { ...manual, guides, variants }
}

export async function pinnedWorksheets(tx: Reader, siteId: string, card: ReferenceCard, productId: string) {
  const [guide] = await readParts<ReferenceGuide>(tx, siteId, card.digest, ['guide/' + productId])
  return guide.worksheets
}
