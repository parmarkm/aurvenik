import type { RefundCommand, RefundRow } from '../../../shared/advanceRefunds'
import type { Books } from '../../../shared/books'
import { refundAdvanceJournal, type Mapping } from '../../../shared/billingJournal'
import { CompanyError } from '../../../shared/company'
import { appendBillingJournal } from '../books'
import { tradingWindow } from '../tradingDay'

export type Posting = { books: Books; actor: string; now: Date }
type Context = Posting & { mapping: Mapping }

function refundJournal({ books, mapping, now }: Context, { revision, amount }: RefundRow['original'], method: RefundRow['original']['method']) {
  try {
    return refundAdvanceJournal(books, mapping, tradingWindow(now, '00:00').day, revision, { amount, method })
  } catch (error) {
    if (error instanceof RangeError) throw new CompanyError(error.message, 400)
    throw error
  }
}

function approve(ctx: Context, { approval, original }: RefundRow, command: Extract<RefundCommand, { action: 'approve' }>) {
  if (approval) throw new CompanyError('This advance already has a refund approval.', 409)
  if ((command.method !== original.method) !== Boolean(command.exception)) {
    throw new CompanyError('Enter an exception reason only when changing the original payment method.', 400)
  }
  refundJournal(ctx, original, command.method)
  const { amount, booking, revision } = original
  return { event: { ...command, actor: ctx.actor, at: ctx.now.toISOString(), amount, booking, revision } }
}

function payout(ctx: Context, row: RefundRow, command: Extract<RefundCommand, { action: 'record' }>) {
  if (!row.approval || row.approval.id !== command.approval) throw new CompanyError('Choose an approved advance refund.', 409)
  if (row.payout) throw new CompanyError('This advance refund is already recorded.', 409)
  const { amount, method, revision, booking } = row.approval
  const { books, actor, now } = ctx
  const at = now.toISOString()
  const change = refundJournal(ctx, row.original, method)
  const post = (tx: Parameters<typeof appendBillingJournal>[0]) => appendBillingJournal(tx, {
    id: command.id, companyId: books.company!.id, revision: books.revision, change,
  }, actor, at)
  return { event: { ...command, method, amount, revision, booking, actor, at }, post }
}

export function prepareRefund(ctx: Context, row: RefundRow, command: RefundCommand) {
  return command.action === 'approve'
    ? { ...approve(ctx, row, command), post: undefined }
    : payout(ctx, row, command)
}
