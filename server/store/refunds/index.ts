import { DirectoryError } from '../../../shared/directory'
import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { refundCommand, type RefundCommand, type RefundEvent } from '../../../shared/advanceRefunds'
import type { AdvanceReceipt } from '../../../shared/advances'
import { CompanyError } from '../../../shared/company'
import type { RefundService } from '../../ports/refunds'
import { write } from '../activity/context'
import { cancelledAdvances, lockRefundSource } from '../billing/refundSource'
import { readPostingBooks, lockBooks } from '../books'
import { authorizeRefund, verifyRefundSession } from './access'
import { prepareRefund, type Posting } from './posting'
import { addEvent, findOperation, refundHistory, type Reader } from './rows'

type Clock = () => Date
const readOnly = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const

function compareOperation(prior: NonNullable<Awaited<ReturnType<typeof findOperation>>>, command: RefundCommand, company: string, actor: string) {
  if (prior.company !== company || prior.event.actor !== actor || !isDeepStrictEqual(prior.command, JSON.parse(JSON.stringify(command)))) {
    throw new CompanyError('This operation already recorded a different refund action.', 409)
  }
  return prior.event
}

function listRows(receipts: AdvanceReceipt[], events: RefundEvent[]) {
  const approvals = new Map(events.flatMap(row => row.action === 'approve' ? [[row.receipt, row] as const] : []))
  const payouts = new Map(events.flatMap(row => row.action === 'record' ? [[row.receipt, row] as const] : []))
  return receipts.toReversed().map(original => ({ original, approval: approvals.get(original.id), payout: payouts.get(original.id) }))
}

async function inspect(tx: Reader, user: Parameters<RefundService['read']>[0]) {
  const { grant } = await authorizeRefund(tx, user, 'list')
  const company = (await readPostingBooks(tx)).company
  const result = company && listRows((await cancelledAdvances(tx, company.id, undefined, grant?.outletId)).receipts, await refundHistory(tx, company.id))
  verifyRefundSession()
  return result ?? []
}

async function prepare(tx: Reader, state: Posting, command: RefundCommand) {
  const company = state.books.company!.id
  const { receipts, mapping } = await cancelledAdvances(tx, company, command.receipt)
  if (!receipts.length || !mapping) throw new CompanyError('Choose a paid advance from a cancelled pre-order.', 400)
  const [row] = listRows(receipts, await refundHistory(tx, company, command.receipt))
  return prepareRefund({ ...state, mapping }, row, command)
}

function saveRefund(db: PgliteDatabase, clock: Clock): RefundService['save'] {
  return (input, user) => write(db, async tx => {
    const command = refundCommand.parse(input)
    const { actor, grant } = await authorizeRefund(tx, user, command.action)
    await lockRefundSource(tx)
    await lockBooks(tx)
    const books = await readPostingBooks(tx)
    if (!books.company) throw new CompanyError('Set up the legal company before refunding advances.', 400)
    const company = books.company.id
    if (grant && !(await cancelledAdvances(tx, company, command.receipt, grant.outletId)).receipts.length) {
      throw new DirectoryError('Choose a cancelled advance for this outlet.', 403)
    }
    const prior = await findOperation(tx, command.id)
    if (prior) { verifyRefundSession(); return compareOperation(prior, command, company, actor) }
    if (grant?.revision !== command.policyRevision || grant?.directoryRevision !== command.directoryRevision) {
      throw new CompanyError('Reload refunds and review your access again.', 409)
    }
    const { event, post } = await prepare(tx, { books, actor, now: clock() }, command)
    await post?.(tx)
    const saved = await addEvent(tx, company, command, event)
    verifyRefundSession()
    return saved
  })
}

export function refundStore(db: PgliteDatabase, clock: Clock): RefundService {
  return { read: user => db.transaction(tx => inspect(tx, user), readOnly), save: saveRefund(db, clock) }
}
