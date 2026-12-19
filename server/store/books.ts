import { isDeepStrictEqual } from 'node:util'
import { eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { bookInputSchema, validateChange, type BookEntry, type BookInput, type Books } from '../../shared/books'
import { write } from './activity/context'
import { CompanyError, readCompany } from './company'

const history = pgTable('company_books', {
  id: text('operation_id').primaryKey(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  actor: text().notNull(),
  at: text().notNull(),
  change: jsonb('proposal').$type<BookEntry['change']>().notNull(),
})

export const createBooks = sql`
  CREATE TABLE IF NOT EXISTS company_books (
    operation_id text PRIMARY KEY, company_id text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
    actor text NOT NULL, at text NOT NULL, proposal jsonb NOT NULL, UNIQUE (company_id, revision)
  )
`

async function snapshot(tx: Pick<PgliteDatabase, 'select'>): Promise<Books> {
  const company = await readCompany(tx)
  if (!company) return { company, revision: 0, entries: [] }
  const entries = await tx.select().from(history).where(eq(history.companyId, company.id)).orderBy(history.revision)
  return { company, revision: entries.at(-1)?.revision ?? 0, entries }
}

function replay(prior: BookEntry, input: BookInput, actor: string) {
  if (prior.actor !== actor || prior.companyId !== input.companyId || prior.revision !== input.revision + 1 ||
      !isDeepStrictEqual(prior.change, input.change)) {
    throw new CompanyError('This approval belongs to another proposal or operator.', 409)
  }
  return prior
}

function checkProposal(state: Books, input: BookInput) {
  if (state.company?.id !== input.companyId || state.revision !== input.revision) {
    throw new CompanyError('Reload the company books and review the change again.', 409)
  }
  const error = validateChange(state.entries, input.change)
  if (error) throw new CompanyError(error, 400)
}

export function booksStore(db: PgliteDatabase, clock: () => Date) {
  async function saveBook(command: BookInput, actor: string): Promise<BookEntry> {
    const parsed = bookInputSchema.safeParse(command)
    if (!parsed.success || !actor.trim()) throw new CompanyError('Check the book entry and approval details.', 400)
    const input = parsed.data
    return write(db, async tx => {
      await tx.execute(sql`LOCK TABLE company_books IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(history).where(eq(history.id, input.id))
      if (prior) return replay(prior, input, actor)
      checkProposal(await snapshot(tx), input)
      const entry = { ...input, revision: input.revision + 1, actor, at: clock().toISOString() }
      await tx.insert(history).values(entry)
      return entry
    })
  }
  const books = () => db.transaction(snapshot, { accessMode: 'read only', isolationLevel: 'repeatable read' })
  return { books, saveBook }
}
