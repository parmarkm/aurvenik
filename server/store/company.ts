import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { companyInputSchema, type Company, type CompanyInput } from '../../shared/company'
import { write } from './activity/context'

// One immutable creation snapshot for this installation, independent of receipt settings.
const company = pgTable('legal_company', {
  operationId: text('operation_id').primaryKey(),
  actor: text().notNull(),
  result: jsonb().$type<Company>().notNull(),
})

export const createCompany = sql`
  CREATE TABLE IF NOT EXISTS legal_company (
    operation_id text PRIMARY KEY, actor text NOT NULL, result jsonb NOT NULL,
    singleton boolean NOT NULL DEFAULT true CHECK (singleton) UNIQUE
  )
`

export class CompanyError extends Error {
  constructor(message: string, readonly statusCode: 400 | 409) { super(message) }
}

function replay(prior: typeof company.$inferSelect, input: CompanyInput, actor: string) {
  if (prior.operationId !== input.id) {
    throw new CompanyError('A legal company is already recorded. Reopen General to review it.', 409)
  }
  if (prior.actor !== actor || prior.result.legalName !== input.legalName || prior.result.companyType !== input.companyType) {
    throw new CompanyError('This request ID belongs to another proposal or operator.', 409)
  }
  return prior.result
}

export async function readCompany(db: Pick<PgliteDatabase, 'select'>): Promise<Company | null> {
  const [record] = await db.select().from(company)
  return record?.result ?? null
}

export function companyStore(db: PgliteDatabase, clock: () => Date) {
  async function create(command: CompanyInput, actor: string): Promise<Company> {
    const checked = companyInputSchema.safeParse(command)
    if (!checked.success || !actor.trim()) throw new CompanyError('Check the legal name, type and request details.', 400)
    const { id, legalName, companyType } = checked.data
    return write(db, async tx => {
      await tx.execute(sql`LOCK TABLE legal_company IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(company)
      if (prior) return replay(prior, checked.data, actor)
      const result = { id: randomUUID(), legalName, companyType, createdAt: clock().toISOString() }
      await tx.insert(company).values({ operationId: id, actor, result })
      return result
    })
  }
  return { read: () => readCompany(db), create }
}
