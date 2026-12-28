import type { Books } from '../../../shared/books'
import { CompanyError } from '../../../shared/company'
import type { DemandDraftCommand } from '../../../shared/demandDrafts'
import { draftInvoiceSource } from '../billing/draftSource'
import { appendBillingJournal } from '../books'
import { tradingWindow } from '../tradingDay'
import { banks, draftInvoices, companyFor } from './invoices'
import { appendDraft, draftRows, draftAllocations, duplicateInstrument } from './rows'

type Writer = Parameters<typeof appendBillingJournal>[0]
type Context = { books: Books; actor: string; now: Date }

export async function receiveDraft(tx: Writer, context: Context, command: Extract<DemandDraftCommand, { action: 'receive' }>) {
  const company = companyFor(context.books)
  const choices = await draftInvoices(tx, company)
  if (!choices.enabled) throw new CompanyError('Enable demand draft in Payment Settings first.', 400)
  const invoice = choices.eligible.find(row => row.id === command.invoice)
  if (!invoice || command.amount > invoice.available) throw new CompanyError('Choose an eligible credit invoice and check its available balance.', 409)
  const bank = command.bank.replace(/\s+/g, ' ').toLowerCase()
  const instrument = bank + ':' + command.reference
  if (await duplicateInstrument(tx, company, instrument)) throw new CompanyError('This bank and draft reference are already recorded.', 409)
  return appendDraft(tx, company, command, {
    ...command, number: invoice.number, actor: context.actor, at: context.now.toISOString(),
  }, instrument)
}

async function clearDraft(tx: Writer, context: Context, draft: { invoice: string; number: string; amount: number },
  command: Extract<DemandDraftCommand, { action: 'clear' }>) {
  const { books, actor, now } = context
  const companyId = companyFor(books)
  const source = await draftInvoiceSource(tx, companyId)
  const receivable = source.policy?.receivable
  if (!receivable || !banks(books, source).some(account => account.code === command.account)) {
    throw new CompanyError('Select an existing bank asset account in Books.', 400)
  }
  const outstanding = source.invoices.find(row => row.id === draft.invoice)?.outstanding ?? 0
  const previous = (await draftAllocations(tx, companyId, draft.invoice)).get(draft.invoice)
  if (draft.amount > outstanding - (previous?.cleared ?? 0)) throw new CompanyError('The invoice balance changed. Review the draft before clearing.', 409)
  await appendBillingJournal(tx, { id: command.id, companyId, revision: books.revision, change: {
    kind: 'journal', date: tradingWindow(now, '00:00').day, narration: 'Demand draft clearance · ' + draft.number,
    lines: [
      { code: command.account, side: 'debit', paise: draft.amount },
      { code: receivable, side: 'credit', paise: draft.amount },
    ],
  } }, actor, now.toISOString())
}

export async function resolveDraft(tx: Writer, context: Context, command: Exclude<DemandDraftCommand, { action: 'receive' }>) {
  const company = companyFor(context.books)
  const row = (await draftRows(tx, company)).find(row => row.received.id === command.draft)
  if (!row || row.resolution) throw new CompanyError('Choose a demand draft still pending clearance.', 409)
  const { invoice, number, amount } = row.received
  if (command.action === 'clear') await clearDraft(tx, context, row.received, command)
  return appendDraft(tx, company, command, { ...command, invoice, number, amount, actor: context.actor, at: context.now.toISOString() })
}
