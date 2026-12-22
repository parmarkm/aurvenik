import { isDeepStrictEqual } from 'node:util'
import { and, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { assess, checkInputSchema, ruleInputSchema, validateRule } from '../../shared/tax'
import type { CheckInput, RuleInput, TaxBook, TaxRecord, TaxRule } from '../../shared/tax'
import type { TaxService } from '../ports/tax'
import { write } from './activity/context'
import { CompanyError, readCompany } from './company'
import { readRegistrations } from './registrations'
import { readSites } from './sites'
import { readTradingBrand } from './tradingBrand'

type Entry = TaxRule | TaxRecord
type Command = RuleInput | CheckInput
type Database = Pick<PgliteDatabase, 'select'>
type Clock = () => Date

const history = pgTable('company_tax_history', {
  id: text('operation_id').primaryKey(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  entry: jsonb().$type<Entry>().notNull(),
})

export const createTax = sql`
  CREATE TABLE IF NOT EXISTS company_tax_history (
    operation_id text PRIMARY KEY, company_id text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
    entry jsonb NOT NULL, UNIQUE (company_id, revision),
    CHECK (entry->>'id' = operation_id AND entry->>'companyId' = company_id AND (entry->>'revision')::int = revision),
    CHECK ((entry ? 'rule') <> (entry ? 'document'))
  )
`

const isRule = (entry: Entry): entry is TaxRule => 'rule' in entry
const isCheck = (entry: Entry): entry is TaxRecord => 'document' in entry

async function snapshot(tx: Database): Promise<TaxBook> {
  const company = await readCompany(tx)
  if (!company) return { company, brand: null, sites: [], registrations: [], revision: 0, rules: [], checks: [] }
  const rows = await tx.select().from(history).where(eq(history.companyId, company.id)).orderBy(history.revision)
  const entries = rows.map(row => row.entry)
  return {
    company, brand: await readTradingBrand(tx), sites: await readSites(tx), registrations: await readRegistrations(tx),
    revision: rows.at(-1)?.revision ?? 0, rules: entries.filter(isRule), checks: entries.filter(isCheck),
  }
}

function original(entry: Entry): Command {
  const stamp = { id: entry.id, companyId: entry.companyId, revision: entry.revision - 1 }
  if (isRule(entry)) return { ...stamp, rule: entry.rule }
  return { ...stamp, document: entry.document, tradingName: entry.tradingName }
}

function replay(prior: Entry, input: Command, actor: string) {
  if (actor !== prior.actor || !isDeepStrictEqual(original(prior), input)) {
    throw new CompanyError('This approval belongs to another proposal or operator.', 409)
  }
  return prior
}

function prepare(book: TaxBook, input: Command, actor: string, clock: Clock): Entry {
  if (!book.company || book.company.id !== input.companyId || book.revision !== input.revision) {
    throw new CompanyError('Reload GST rules and review the change again.', 409)
  }
  const stamp = { actor, at: clock().toISOString(), revision: book.revision + 1 }
  if ('rule' in input) {
    validateRule(book, input.rule)
    return { ...input, ...stamp }
  }
  if ((book.brand?.currentName ?? '') !== input.tradingName) {
    throw new CompanyError('Review the current trading name before saving the check.', 409)
  }
  return { ...input, ...stamp, legalName: book.company.legalName, result: assess(book, input.document) }
}

function append(db: PgliteDatabase, clock: Clock, input: Command, actor: string) {
  if (!actor.trim()) throw new CompanyError('Sign in to approve this change.', 400)
  return write(db, async tx => {
    await tx.execute(sql`LOCK TABLE company_tax_history IN SHARE ROW EXCLUSIVE MODE`)
    const [prior] = await tx.select().from(history).where(eq(history.id, input.id))
    // A retry is bound to the original approval, even after later tax or brand changes.
    if (prior) return replay(prior.entry, input, actor)
    const entry = prepare(await snapshot(tx), input, actor, clock)
    const { id, companyId, revision } = entry
    await tx.insert(history).values({ id, companyId, revision, entry })
    return entry
  })
}

export function taxStore(db: PgliteDatabase, clock: Clock): TaxService {
  async function saveRule(command: RuleInput, actor: string) {
    const parsed = ruleInputSchema.safeParse(command)
    if (!parsed.success) throw new CompanyError('Check the rule, evidence and approval details.', 400)
    const entry = await append(db, clock, parsed.data, actor)
    if (!isRule(entry)) throw new Error('Invalid stored rule')
    return entry
  }

  async function saveCheck(command: CheckInput, actor: string) {
    const parsed = checkInputSchema.safeParse(command)
    if (!parsed.success) throw new CompanyError('Check the document, lines and approval details.', 400)
    const entry = await append(db, clock, parsed.data, actor)
    if (!isCheck(entry)) throw new Error('Invalid stored assessment')
    return entry
  }

  const read = () => db.transaction(snapshot, { accessMode: 'read only', isolationLevel: 'repeatable read' })
  return { read, saveRule, saveCheck }
}

// Counter billing needs applicable sale rules, not previously assessed documents.
export async function readSaleTax(tx: Database, siteId: string): Promise<TaxBook> {
  const company = await readCompany(tx)
  if (!company) throw new CompanyError('Review the selling company.', 400)
  const rows = await tx.select({ entry: history.entry }).from(history)
    .where(and(eq(history.companyId, company.id), sql`${history.entry}#>>'{rule,flow}' = 'sale'
      AND ${history.entry}#>>'{rule,siteId}' = ${siteId}`)).orderBy(history.revision)
  return {
    company, brand: await readTradingBrand(tx), sites: await readSites(tx), registrations: await readRegistrations(tx),
    revision: rows.at(-1)?.entry.revision ?? 0, rules: rows.map(row => row.entry).filter(isRule), checks: [],
  }
}

export { snapshot as readTax }
