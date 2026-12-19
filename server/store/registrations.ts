import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  registrationInputSchema, registrationMatchesState, registrationOverlaps, type Registration, type RegistrationInput,
} from '../../shared/registration'
import { write } from './activity/context'
import { CompanyError } from './company'
import { readSites } from './sites'

const periods = pgTable('site_registrations', {
  operationId: text('operation_id').primaryKey(),
  result: jsonb().$type<Registration>().notNull(),
})

export const createRegistrations = sql`
  CREATE TABLE IF NOT EXISTS site_registrations (
    operation_id text PRIMARY KEY, result jsonb NOT NULL,
    CHECK (result->>'from' <= result->>'through')
  )
`

export async function readRegistrations(db: Pick<PgliteDatabase, 'select'>): Promise<Registration[]> {
  const rows = await db.select().from(periods)
    .orderBy(sql`${periods.result}->>'from'`, sql`${periods.result}->>'siteId'`)
  return rows.map(row => row.result)
}

function replay(prior: Registration, input: RegistrationInput, actor: string) {
  const { siteId, status, gstin, from, through } = prior
  if (actor !== prior.actor || !isDeepStrictEqual({ id: input.id, siteId, status, gstin, from, through }, input)) {
    throw new CompanyError('This request ID belongs to another proposal or operator.', 409)
  }
  return prior
}

async function checkPeriod(tx: Pick<PgliteDatabase, 'select'>, input: RegistrationInput) {
  const site = (await readSites(tx)).find(item => item.id === input.siteId)
  if (!site) throw new CompanyError('Select an existing operating site.', 409)
  if (!registrationMatchesState(input, site.stateCode)) {
    throw new CompanyError('The GSTIN state code must match the selected site.', 400)
  }
  const rows = await readRegistrations(tx)
  if (registrationOverlaps(rows, input)) {
    throw new CompanyError('Registration dates overlap an existing period at this site. Review the dates.', 409)
  }
}

export function registrationStore(db: PgliteDatabase, clock: () => Date) {
  async function recordRegistration(command: RegistrationInput, actor: string): Promise<Registration> {
    const checked = registrationInputSchema.safeParse(command)
    if (!checked.success || !actor.trim()) throw new CompanyError('Check the site, registration status, GSTIN and dates.', 400)
    const { id, ...data } = checked.data
    return write(db, async tx => {
      // Serialize the interval check and insert, including racing proposals with different request IDs.
      await tx.execute(sql`LOCK TABLE site_registrations IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(periods).where(eq(periods.operationId, id))
      if (prior) return replay(prior.result, checked.data, actor)
      await checkPeriod(tx, checked.data)
      const result = { ...data, id: randomUUID(), actor, createdAt: clock().toISOString() }
      await tx.insert(periods).values({ operationId: id, result })
      return result
    })
  }
  return { registrations: () => readRegistrations(db), recordRegistration }
}
