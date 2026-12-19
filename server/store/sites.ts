import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { siteInputSchema, type Site, type SiteInput } from '../../shared/site'
import { write } from './activity/context'
import { CompanyError, readCompany } from './company'
import { linkedCompanyId } from './tradingBrand'

const operatingSites = pgTable('company_sites', {
  operationId: text('operation_id').primaryKey(),
  code: text().notNull().unique(),
  actor: text().notNull(),
  result: jsonb().$type<Site>().notNull(),
})

export const createSites = sql`
  CREATE TABLE IF NOT EXISTS company_sites (
    operation_id text PRIMARY KEY, code text NOT NULL UNIQUE, actor text NOT NULL, result jsonb NOT NULL,
    CHECK (code = result->>'code' AND code ~ '^[A-Z0-9-]{2,12}$')
  )
`

function replay(prior: typeof operatingSites.$inferSelect, input: SiteInput, actor: string) {
  const { companyId, code, location, stateCode, activities } = prior.result
  const original = { id: prior.operationId, companyId, code, location, stateCode, activities }
  if (prior.actor !== actor || !isDeepStrictEqual(original, input)) {
    throw new CompanyError('This request ID belongs to another proposal or operator.', 409)
  }
  return prior.result
}

async function checkSite(db: Pick<PgliteDatabase, 'select'>, { companyId, code }: SiteInput) {
  if ((await readCompany(db))?.id !== companyId || await linkedCompanyId(db) !== companyId) {
    throw new CompanyError('Review the saved company and link its trading brand first.', 409)
  }
  const [existing] = await db.select().from(operatingSites).where(eq(operatingSites.code, code))
  if (existing) throw new CompanyError('That site code is already used. Check the saved sites.', 409)
}

export async function readSites(db: Pick<PgliteDatabase, 'select'>): Promise<Site[]> {
  const records = await db.select().from(operatingSites).orderBy(operatingSites.code)
  return records.map(record => record.result)
}

export function siteStore(db: PgliteDatabase, clock: () => Date) {
  async function addSite(command: SiteInput, actor: string): Promise<Site> {
    const checked = siteInputSchema.safeParse(command)
    if (!checked.success || !actor.trim()) throw new CompanyError('Check the company, site and request details.', 400)
    const { id, ...data } = checked.data
    return write(db, async tx => {
      await tx.execute(sql`LOCK TABLE company_sites IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(operatingSites).where(eq(operatingSites.operationId, id))
      if (prior) return replay(prior, checked.data, actor)
      await checkSite(tx, checked.data)
      const result = { ...data, id: randomUUID(), createdAt: clock().toISOString() }
      await tx.insert(operatingSites).values({ operationId: id, code: data.code, actor, result })
      return result
    })
  }
  return { sites: () => readSites(db), addSite }
}
