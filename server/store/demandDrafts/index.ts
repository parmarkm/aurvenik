import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import { demandDraftCommand, type DemandDraftCommand } from '../../../shared/demandDrafts'
import type { DemandDraftService } from '../../ports/demandDrafts'
import { write } from '../activity/context'
import { lockDraftInvoices } from '../billing/draftSource'
import { lockBooks, readPostingBooks } from '../books'
import { requireOwner, verifyOwnerSession } from '../ownerAccess'
import { banks, companyFor, draftInvoices } from './invoices'
import { draftRows, priorDraftOperation } from './rows'
import { receiveDraft, resolveDraft } from './write'

function replay(prior: NonNullable<Awaited<ReturnType<typeof priorDraftOperation>>>, company: string, actor: string, command: DemandDraftCommand) {
  if (prior.company !== company || prior.event.actor !== actor || !isDeepStrictEqual(prior.command, command)) {
    throw new CompanyError('This operation belongs to another demand draft action.', 409)
  }
  verifyOwnerSession()
  return prior.event
}

function save(db: PgliteDatabase, clock: () => Date): DemandDraftService['save'] {
  return (input, user) => write(db, async tx => {
    const command = demandDraftCommand.parse(input)
    const actor = await requireOwner(tx, user)
    await lockDraftInvoices(tx)
    await lockBooks(tx)
    const books = await readPostingBooks(tx)
    const company = companyFor(books)
    const prior = await priorDraftOperation(tx, command.id)
    if (prior) return replay(prior, company, actor, command)
    const context = { books, actor, now: clock() }
    const result = command.action === 'receive' ? await receiveDraft(tx, context, command) : await resolveDraft(tx, context, command)
    verifyOwnerSession()
    return result
  })
}

export function demandDraftStore(db: PgliteDatabase, clock: () => Date): DemandDraftService {
  return {
    read: user => db.transaction(async tx => {
      await requireOwner(tx, user)
      const books = await readPostingBooks(tx)
      const company = companyFor(books)
      const choices = await draftInvoices(tx, company)
      const rows = await draftRows(tx, company)
      verifyOwnerSession()
      return { enabled: choices.enabled, invoices: choices.eligible, rows, accounts: banks(books, choices) }
    }),
    save: save(db, clock),
  }
}
