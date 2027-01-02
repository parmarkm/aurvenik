import { randomUUID } from 'node:crypto'
import { previewBilling, type BillDraft, type BillEntry } from '../../../shared/billing'
import { retailRefundJournal } from '../../../shared/billingJournal'
import { CompanyError } from '../../../shared/company'
import { appendBillingJournal } from '../books'
import { post } from './post'
import { retailSource } from './returnSource'
import type { Writer } from './rows'

export { retailSource }

type Source = Awaited<ReturnType<typeof retailSource>>

// Simulate the same sequence in a private context for both review and save.
// Only post() can actually allocate the serial and write its journal.
function creditPlan({ ctx, issueId, company, doc, creditIds }: Source, reason: string) {
  if (creditIds.length) return []
  let context = ctx
  return doc.result.lines.map(({ base }, index) => {
    const draft: BillDraft = {
      id: randomUUID(), companyId: company, revision: context.entries.length,
      change: { kind: 'credit', original: issueId, line: index + 1, amount: base, reason },
    }
    const preview = previewBilling(context, draft)
    const step = { context, draft, preview }
    const journal = context.books.revision + 1
    const planned: BillEntry = {
      ...draft, revision: draft.revision + 1, actor: '', at: ctx.now, journal, document: preview.document,
    }
    context = { ...context, books: { ...context.books, revision: journal }, entries: [...context.entries, planned] }
    return step
  })
}

function proposedPayout({ ctx, mapping, view }: Source) {
  try {
    return retailRefundJournal(ctx.books, mapping, ctx.today, view.receipt, view)
  } catch (error) {
    if (error instanceof RangeError) throw new CompanyError(error.message, 400)
    throw error
  }
}

export function checkRetailApproval(source: Source, reason: string) {
  proposedPayout(source)
  creditPlan(source, reason)
}

export async function approveRetailCredit(tx: Writer, source: Source, actor: string, reason: string, proof: string) {
  proposedPayout(source)
  const credits = [...source.view.credits]
  const creditIds = [...source.creditIds]
  for (const { context, draft, preview } of creditPlan(source, reason)) {
    const saved = await post(tx, draft, actor, context, { ...preview, proof })
    credits.push(saved.document!.number)
    creditIds.push(saved.id)
  }
  return { credits, creditIds }
}

export function checkRetailPayout(source: Source) {
  if (!source.creditIds.length) throw new CompanyError('Obtain the approved credit notes before refunding this sale.', 409)
  return proposedPayout(source)
}

export async function payoutJournal(tx: Writer, source: Source, id: string, actor: string) {
  const { company: companyId, ctx } = source
  const input = { id, companyId, revision: ctx.books.revision, change: checkRetailPayout(source) }
  const entry = await appendBillingJournal(tx, input, actor, ctx.now)
  return entry.revision
}
