import { and, eq, sql } from 'drizzle-orm'
import { integer, pgTable, text } from 'drizzle-orm/pg-core'
import { StudioError } from '../../../shared/studio'
import { denied, digest, type Reader, type Writer } from './scope'

const files = pgTable('studio_assets', {
  siteId: text('site_id').notNull(),
  id: text().notNull(),
  type: text().notNull(),
  part: integer().notNull(),
  data: text().notNull(),
})

export const createAssets = sql`
  CREATE TABLE IF NOT EXISTS studio_assets (
    site_id text NOT NULL, id text NOT NULL, type text NOT NULL, part integer NOT NULL, data text NOT NULL,
    PRIMARY KEY (site_id, id, part), CHECK (part >= 0)
  )
`

function assetAt(siteId: string, id: string) {
  return and(eq(files.siteId, siteId), eq(files.id, id))
}

// A PDF can occupy most of a 64 MiB package. Bound each database message,
// and keep binary data out of all history and catalogue projections.
const chunk = 768 * 1024

export async function storeAsset(tx: Writer, siteId: string, type: string, bytes: Buffer) {
  const id = digest(bytes)
  const [prior] = await tx.select({ type: files.type }).from(files).where(assetAt(siteId, id)).limit(1)
  if (prior) {
    if (prior.type !== type) throw new StudioError('Conflicting file type for this attachment.', 409)
    return id
  }
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    const data = bytes.subarray(offset, offset + chunk).toString('base64')
    await tx.insert(files).values({ siteId, id, type, part: offset / chunk, data })
  }
  return id
}

export async function retrieveAsset(tx: Reader, siteId: string, id: string, requiredType?: string) {
  const rows = await tx.select().from(files).where(assetAt(siteId, id)).orderBy(files.part)
  if (!rows.length && !requiredType) denied()
  const type = requiredType ?? rows[0].type
  if (!rows.length || rows.some((row, index) => row.part !== index || row.type !== type)) {
    throw new StudioError('Restore missing or damaged media from backup before sign-off.', 409)
  }
  const data = rows.map(row => row.data).join('')
  const bytes = Buffer.from(data, 'base64')
  if (digest(bytes) !== id || bytes.toString('base64') !== data) {
    throw new StudioError('Restore damaged media from backup.', 409)
  }
  return { type, data }
}
