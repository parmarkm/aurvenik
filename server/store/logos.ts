import { write } from './activity/context'
import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { customType, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'

const binary = customType<{ data: Buffer; driverData: Uint8Array }>({
  dataType: () => 'bytea',
  fromDriver: data => Buffer.from(data),
})

const logos = pgTable('counter_logos', {
  id: text('id').primaryKey(),
  data: binary('data').notNull(),
})

export const createLogos = sql`
  CREATE TABLE IF NOT EXISTS counter_logos (
    id text PRIMARY KEY,
    data bytea NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 524288)
  )
`

// Receipts reference the digest. A later upload can never replace those bytes.
export function logoStore(db: PgliteDatabase) {
  return {
    async save(data: Buffer) {
      const id = createHash('sha256').update(data).digest('hex')
      await write(db, async tx => tx.insert(logos).values({ id, data }).onConflictDoNothing())
      return { id }
    },
    async read(id: string): Promise<Buffer | undefined> {
      const [row] = await db.select({ data: logos.data }).from(logos).where(eq(logos.id, id))
      return row?.data
    },
    async has(id: string) {
      const [row] = await db.select({ id: logos.id }).from(logos).where(eq(logos.id, id))
      return Boolean(row)
    },
  }
}

export type LogoStore = ReturnType<typeof logoStore>
