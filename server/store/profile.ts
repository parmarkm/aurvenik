import { isDeepStrictEqual } from 'node:util'
import { desc, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { profileInputSchema, singleRecord, type ProfileInput, type ProfileRecord, type ProfileSnapshot } from '../../shared/profile'
import type { Directory } from '../../shared/directory'
import { checkDocument, insertDocument, readDocument } from './profileDocuments'
import { checkBank } from './profileBanks'
import { checkLicence } from './profileLicences'
import { checkDirector } from './profileDirectors'
import { write } from './activity/context'
import { CompanyError, readCompany } from './company'

const changes = pgTable('company_profile_history', {
  operationId: text('operation_id').primaryKey(),
  actor: text().notNull(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull().unique(),
  section: text().$type<ProfileRecord['section']>().notNull(),
  recordId: text('record_id').notNull(),
  values: jsonb('fields').$type<ProfileRecord['values']>().notNull(),
  at: text().notNull(),
})

export const createProfile = sql`
  CREATE TABLE IF NOT EXISTS company_profile_history (
    operation_id text PRIMARY KEY, actor text NOT NULL, company_id text NOT NULL,
    revision integer NOT NULL UNIQUE CHECK (revision > 0),
    section text NOT NULL, record_id text NOT NULL, fields jsonb NOT NULL, at text NOT NULL
  )
`

type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>

function record({ section, recordId, revision, values, at }: typeof changes.$inferSelect): ProfileRecord {
  return { section, recordId, revision, values, at }
}

async function snapshot(tx: Reader): Promise<ProfileSnapshot> {
  const company = await readCompany(tx)
  const current = await tx.selectDistinctOn([changes.section, changes.recordId]).from(changes)
    .orderBy(changes.section, changes.recordId, desc(changes.revision))
  const records = current.map(record).sort((a, b) => a.revision - b.revision)
  return { company, revision: records.at(-1)?.revision ?? 0, records }
}

async function replay(tx: Reader, prior: typeof changes.$inferSelect, input: ProfileInput, actor: string) {
  const { file, ...values } = input.values
  if (actor !== prior.actor || input.companyId !== prior.companyId || input.recordId !== prior.recordId ||
      input.section !== prior.section || input.revision + 1 !== prior.revision || !isDeepStrictEqual(values, prior.values) ||
      (prior.section === 'documents' && (await readDocument(tx, prior.revision))?.file !== file)) {
    throw new CompanyError('This approval belongs to a different change or operator.', 409)
  }
  return record(prior)
}

async function checkProfile(tx: Reader, input: ProfileInput, external?: Directory) {
  const state = await snapshot(tx)
  if (state.company?.id !== input.companyId || input.revision !== state.revision) {
    throw new CompanyError('Reopen the current company profile and review your change again.', 409)
  }
  if (singleRecord(input.section)) {
    if (input.recordId !== input.companyId) throw new CompanyError('Check the company record.', 400)
    return
  }
  const records = state.records.filter(row => row.section === input.section)
  if (input.recordId === input.companyId ||
      (input.recordId !== input.id && !records.some(row => row.recordId === input.recordId))) {
    throw new CompanyError('Check the selected profile record.', 400)
  }
  if (input.section === 'documents') checkDocument(state.records, input)
  if (input.section === 'banks') checkBank(records, input)
  if (input.section === 'licences') await checkLicence(tx, records, input)
  if (input.section === 'directors') await checkDirector(tx, records, input, external)
}

export function profileStore(db: PgliteDatabase, clock: () => Date) {
  async function saveProfile(command: ProfileInput, actor: string, external?: Directory): Promise<ProfileRecord> {
    const checked = profileInputSchema.safeParse(command)
    if (!checked.success || !actor.trim()) throw new CompanyError('Check the company profile fields.', 400)
    const input = checked.data
    return write(db, async tx => {
      await tx.execute(sql`LOCK TABLE company_profile_history IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(changes).where(eq(changes.operationId, input.id))
      if (prior) return replay(tx, prior, input, actor)
      await checkProfile(tx, input, external)
      const { id, values: { file, ...values }, ...fields } = input
      const change = { ...fields, values, operationId: id, actor, revision: input.revision + 1, at: clock().toISOString() }
      await tx.insert(changes).values(change)
      if (input.section === 'documents') await insertDocument(tx, change.revision, file)
      return record(change)
    })
  }
  const profile = () => db.transaction(snapshot, { accessMode: 'read only', isolationLevel: 'repeatable read' })
  async function documents() {
    const rows = await db.select().from(changes).where(eq(changes.section, 'documents')).orderBy(desc(changes.revision))
    return rows.map(record)
  }
  return { profile, saveProfile, documents, document: (revision: number) => readDocument(db, revision) }
}
