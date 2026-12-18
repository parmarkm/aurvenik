import { write } from './activity/context'
import { sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Section, Settings } from '../../shared/settings'

const sections = pgTable('counter_settings', {
  section: text('section').$type<Section>().primaryKey(),
  value: jsonb('value').$type<Settings[Section]>().notNull(),
})

export const createSettings = sql`
  CREATE TABLE IF NOT EXISTS counter_settings (
    section text PRIMARY KEY,
    value jsonb NOT NULL
  )
`

export async function readSettings(db: Pick<PgliteDatabase, 'select'>): Promise<Partial<Settings>> {
  const rows = await db.select().from(sections)
  return Object.fromEntries(rows.map(({ section, value }) => [section, value]))
}

export function settingsStore(db: PgliteDatabase) {
  return {
    read: () => readSettings(db),
    async write<K extends Section>(section: K, value: Settings[K]): Promise<void> {
      await write(db, async tx => tx.insert(sections).values({ section, value }).onConflictDoUpdate({
        target: sections.section,
        set: { value: sql`excluded.value` },
        setWhere: sql`${sections.value} IS DISTINCT FROM excluded.value`,
      }))
    },
  }
}
