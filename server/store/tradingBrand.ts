import { sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { defaultSettings } from '../../shared/settings'
import { brandInputSchema, type BrandInput, type TradingBrand } from '../../shared/tradingBrand'
import { write } from './activity/context'
import { CompanyError, readCompany } from './company'
import { readSettings } from './settings'

const brands = pgTable('company_brands', {
  operationId: text('operation_id').primaryKey(),
  actor: text().notNull(),
  result: jsonb().$type<TradingBrand>().notNull(),
})

// The General profile keeps its identity when its receipt name changes.
export const createBrands = sql`
  CREATE TABLE IF NOT EXISTS company_brands (
    operation_id text PRIMARY KEY, actor text NOT NULL, result jsonb NOT NULL,
    profile text NOT NULL DEFAULT 'general' CHECK (profile = 'general') UNIQUE
  )
`

export async function linkedCompanyId(tx: Pick<PgliteDatabase, 'select'>) {
  const [record] = await tx.select().from(brands)
  return record?.result.companyId
}

async function currentName(tx: Pick<PgliteDatabase, 'select'>) {
  return ((await readSettings(tx)).general ?? defaultSettings.general).businessName
}

function replay(prior: typeof brands.$inferSelect, input: BrandInput, actor: string) {
  if (prior.operationId !== input.id) {
    throw new CompanyError('The trading brand is already linked. Reopen General to review it.', 409)
  }
  if (prior.actor !== actor || prior.result.nameAtLink !== input.name || prior.result.companyId !== input.companyId) {
    throw new CompanyError('This request ID belongs to another proposal or operator.', 409)
  }
  return prior.result
}

export async function readTradingBrand(tx: Pick<PgliteDatabase, 'select'>): Promise<TradingBrand | null> {
  const [record] = await tx.select().from(brands)
  return record ? { ...record.result, currentName: await currentName(tx) } : null
}

export function tradingBrandStore(db: PgliteDatabase, clock: () => Date) {
  async function linkBrand(command: BrandInput, actor: string): Promise<TradingBrand> {
    const checked = brandInputSchema.safeParse(command)
    if (!checked.success || !actor.trim()) throw new CompanyError('Check the company, brand and request details.', 400)
    const { id, companyId, name } = checked.data
    return write(db, async tx => {
      await tx.execute(sql`LOCK TABLE company_brands IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(brands)
      if (prior) return replay(prior, checked.data, actor)
      if ((await readCompany(tx))?.id !== companyId) throw new CompanyError('Review the saved legal company first.', 409)
      if (await currentName(tx) !== name) throw new CompanyError('The saved receipt name changed. Review General again.', 409)
      const result = { companyId, nameAtLink: name, currentName: name, linkedAt: clock().toISOString() }
      await tx.insert(brands).values({ operationId: id, actor, result })
      return result
    })
  }

  function brand(): Promise<TradingBrand | null> {
    return db.transaction(readTradingBrand)
  }

  return { linkBrand, brand }
}
