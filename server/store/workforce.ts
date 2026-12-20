import { isDeepStrictEqual } from 'node:util'
import { desc, eq, sql } from 'drizzle-orm'
import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError, type Directory } from '../../shared/directory'
import type { StaffIdentity, StaffScope } from '../../shared/staff'
import { employeeScope, validateChange, workforceInputSchema } from '../../shared/workforce'
import type { Employee, Mapping, Workforce, WorkforceEntry, WorkforceInput } from '../../shared/workforce'
import type { WorkforceService } from '../ports/workforce'
import { write } from './activity/context'
import { readCompany } from './company'
import { readSites } from './sites'
import { readDirectory } from './staffDirectoryRows'

type Reader = Pick<PgliteDatabase, 'select'>
type Clock = () => Date

const changes = pgTable('company_workforce_history', {
  id: text('operation_id').primaryKey(),
  companyId: text('company_id').notNull(),
  revision: integer().notNull(),
  entry: jsonb().$type<WorkforceEntry>().notNull(),
})

export const createWorkforce = sql`
  DO $$ BEGIN
    CREATE TABLE IF NOT EXISTS company_workforce_history (
      operation_id text PRIMARY KEY, company_id text NOT NULL, revision integer NOT NULL CHECK (revision > 0),
      entry jsonb NOT NULL, UNIQUE (company_id, revision),
      CHECK (entry->>'id' = operation_id AND entry->>'companyId' = company_id AND (entry->>'revision')::int = revision),
      CHECK (entry#>>'{change,kind}' IN ('mapping','employee'))
    );
    CREATE INDEX IF NOT EXISTS workforce_by_login
      ON company_workforce_history ((entry#>>'{change,employee,username}'), revision DESC);
  END $$
`

function current(history: WorkforceEntry[]) {
  const people = new Map<string, Employee>()
  let mapping: Mapping | null = null
  for (const { change } of history) {
    if (change.kind === 'mapping') mapping = change.mapping
    else people.set(change.employee.code, change.employee)
  }
  return { mapping, employees: [...people.values()], revision: history.at(-1)?.revision ?? 0 }
}

async function snapshot(tx: Reader, directory: Directory): Promise<Workforce> {
  const company = await readCompany(tx)
  const rows = company ? await tx.select().from(changes).where(eq(changes.companyId, company.id)).orderBy(changes.revision) : []
  const history = rows.map(row => row.entry)
  return { company, sites: await readSites(tx), directory, history, ...current(history) }
}

export async function readMapping(tx: Reader): Promise<Mapping | null> {
  const mapping = sql`${changes.entry}#>>'{change,kind}' = 'mapping'`
  const [row] = await tx.select().from(changes).where(mapping).orderBy(desc(changes.revision)).limit(1)
  return row?.entry.change.kind === 'mapping' ? row.entry.change.mapping : null
}

// Logins cannot be moved to another employee. The latest linked record carries
// the current duties. A mapping has no username, an unlinked person has ''.
export async function readStaffScope(tx: Reader, user: StaffIdentity): Promise<StaffScope | undefined> {
  if (!user.username) return
  const login = sql<string>`${changes.entry}#>>'{change,employee,username}'`
  const [link] = await tx.select().from(changes).where(eq(login, user.username)).orderBy(desc(changes.revision)).limit(1)
  if (!link) return
  return employeeScope({ ...current([link.entry]), mapping: await readMapping(tx) }, user)
}

function checkOwner(directory: Directory, actor: string) {
  if (!directory.accounts.some(row => row.active && row.role === 'admin' && row.username === actor)) {
    throw new DirectoryError('An active Owner must approve this change.', 403)
  }
}

function replay(prior: WorkforceEntry, input: WorkforceInput, actor: string) {
  const { id, companyId, directoryRevision, change, revision } = prior
  const original = { id, companyId, directoryRevision, change, revision: revision - 1 }
  if (actor !== prior.actor || !isDeepStrictEqual(input, original)) {
    throw new DirectoryError('This approval belongs to a different change or operator.', 409)
  }
  return prior
}

function append(db: PgliteDatabase, clock: Clock, input: WorkforceInput, actor: string) {
  return write(db, async tx => {
    await tx.execute(sql`LOCK TABLE company_workforce_history IN SHARE ROW EXCLUSIVE MODE`)
    const directory = await readDirectory(tx)
    checkOwner(directory, actor)
    const [prior] = await tx.select().from(changes).where(eq(changes.id, input.id))
    if (prior) return { entry: replay(prior.entry, input, actor), committed: false }
    const book = await snapshot(tx, directory)
    validateChange(book, input)
    const entry = { ...input, actor, at: clock().toISOString(), revision: book.revision + 1 }
    await tx.insert(changes).values({ id: input.id, companyId: input.companyId, revision: entry.revision, entry })
    return { entry, committed: true }
  })
}

export function workforceStore(db: PgliteDatabase, clock: Clock): WorkforceService {
  const options = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const
  async function save(input: WorkforceInput, actor: string, onCommitted?: (username: string) => void) {
    const parsed = workforceInputSchema.safeParse(input)
    if (!parsed.success) throw new DirectoryError('Check the employee, site and approval details.', 400)
    const { entry, committed } = await append(db, clock, parsed.data, actor)
    if (committed && entry.change.kind === 'employee' && entry.change.employee.username) {
      onCommitted?.(entry.change.employee.username)
    }
    return entry
  }
  return {
    read: () => db.transaction(async tx => snapshot(tx, await readDirectory(tx)), options),
    scope: user => db.transaction(tx => readStaffScope(tx, user), options),
    save,
  }
}
