import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { and, desc, eq, sql } from 'drizzle-orm'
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

const postingRules = sql`(proposal->>'kind') IN ('account', 'period', 'lock')`

export const createBooks = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS company_books (
      operation_id text PRIMARY KEY, company_id text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
      actor text NOT NULL, at text NOT NULL, proposal jsonb NOT NULL, UNIQUE (company_id, revision)
    );
    CREATE INDEX IF NOT EXISTS company_books_posting_rules
      ON company_books (company_id, revision) WHERE ${postingRules};
  END $$
`

export async function readBooks(tx: Pick<PgliteDatabase, 'select'>): Promise<Books> {
  const company = await readCompany(tx)
  if (!company) return { company, revision: 0, entries: [] }
  const entries = await tx.select().from(history).where(eq(history.companyId, company.id)).orderBy(history.revision)
  return { company, revision: entries.at(-1)?.revision ?? 0, entries }
}

// Only for posting a journal. Openings, reversals and reports still need the
// full history. The latest revision includes every entry, even omitted ones.
export async function readPostingBooks(tx: Pick<PgliteDatabase, 'select'>): Promise<Books> {
  const company = await readCompany(tx)
  if (!company) return { company, revision: 0, entries: [] }
  const scope = eq(history.companyId, company.id)
  const [latest] = await tx.select({ revision: history.revision }).from(history)
    .where(scope).orderBy(desc(history.revision)).limit(1)
  const entries = await tx.select().from(history).where(and(scope, postingRules)).orderBy(history.revision)
  return { company, revision: latest?.revision ?? 0, entries }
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

type Writer = Pick<PgliteDatabase, 'select' | 'insert' | 'execute'>
type Account = Extract<BookInput['change'], { kind: 'account' }>

export async function lockBooks(tx: Pick<PgliteDatabase, 'execute'>) {
  await tx.execute(sql`LOCK TABLE company_books IN SHARE ROW EXCLUSIVE MODE`)
}

function validate(command: BookInput, actor: string) {
  const parsed = bookInputSchema.safeParse(command)
  if (!parsed.success || !actor.trim()) throw new CompanyError('Check the book entry and approval details.', 400)
  return parsed.data
}

async function priorEntry(tx: Writer, id: string) {
  const [prior] = await tx.select().from(history).where(eq(history.id, id))
  return prior
}

async function append(tx: Writer, state: Books, input: BookInput, actor: string, at: string) {
  checkProposal(state, input)
  const entry = { ...input, revision: input.revision + 1, actor, at }
  await tx.insert(history).values(entry)
  return entry
}

// The source workflow locks Books before reading and owns replay of its whole transaction.
export async function appendAccounts(tx: Writer, books: Books, changes: readonly Account[], actor: string, at: string) {
  const state = await readBooks(tx)
  if (!state.company || books.company?.id !== state.company.id || state.revision !== books.revision) {
    throw new CompanyError('Reload the company books and review the change again.', 409)
  }
  const created: BookEntry[] = []
  for (const change of changes) {
    const fields = { id: randomUUID(), companyId: state.company.id, revision: state.revision, change }
    const input = validate(fields, actor)
    if (input.change.kind !== 'account') throw new CompanyError('Choose an account for the chart.', 400)
    const entry = await append(tx, state, input, actor, at)
    state.entries.push(entry)
    state.revision = entry.revision
    created.push(entry)
  }
  return created
}

async function appendSource(tx: Writer, command: BookInput, actor: string, at: string, source: 'payables' | 'billing') {
  const input = validate(command, actor)
  if (input.change.kind !== 'journal') {
    throw new CompanyError(source === 'payables' ? 'Payables requires a journal.' : 'Billing requires a journal.', 400)
  }
  if (await priorEntry(tx, input.id)) throw new CompanyError('This journal operation was already used.', 409)
  // Only the source adapter may add this marker to the immutable proposal after strict input validation.
  const change = { ...input.change, source }
  const state = source === 'billing' ? await readPostingBooks(tx) : await readBooks(tx)
  return append(tx, state, { ...input, change }, actor, at)
}

export async function appendPayableJournal(tx: Writer, command: BookInput, actor: string, at: string) {
  return appendSource(tx, command, actor, at, 'payables')
}

export async function appendBillingJournal(tx: Writer, command: BookInput, actor: string, at: string) {
  return appendSource(tx, command, actor, at, 'billing')
}

export function booksStore(db: PgliteDatabase, clock: () => Date) {
  async function saveBook(command: BookInput, actor: string): Promise<BookEntry> {
    const input = validate(command, actor)
    return write(db, async tx => {
      await lockBooks(tx)
      const prior = await priorEntry(tx, input.id)
      if (prior) return replay(prior, input, actor)
      return append(tx, await readBooks(tx), input, actor, clock().toISOString())
    })
  }
  const books = () => db.transaction(readBooks, { accessMode: 'read only', isolationLevel: 'repeatable read' })
  return { books, saveBook }
}
