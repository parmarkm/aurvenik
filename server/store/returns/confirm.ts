import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { ReturnConfirmation } from '../../../shared/returns'
import { lockRefundSource } from '../billing/refundSource'
import { approveRetailCredit, payoutJournal } from '../billing/returns'
import { lockBooks } from '../books'
import { denied, type Grant } from './access'
import { conflict, prepare } from './review'
import { addReturn, savedReturn } from './rows'

type Writer = Parameters<Parameters<PgliteDatabase['transaction']>[0]>[0]
type Saved = Awaited<ReturnType<typeof savedReturn>>
type Prepared = Awaited<ReturnType<typeof prepare>>

function replay(saved: Saved, grant: Grant, command: ReturnConfirmation) {
  if (saved.company !== grant.company || saved.outlet !== grant.outlet || saved.actor !== grant.actor) denied()
  if (!isDeepStrictEqual(saved.command, JSON.parse(JSON.stringify(command)))) conflict()
  return saved.view
}

async function post(tx: Writer, prepared: Prepared, command: ReturnConfirmation, actor: string, at: string) {
  const { source, review: { view } } = prepared
  const { id, request, proof } = command
  if (request.action === 'approve') {
    const { reason, disposition } = request
    const { credits, creditIds } = await approveRetailCredit(tx, source, actor, reason, proof)
    return { creditIds, view: { ...view, credits, approval: { at, reason, disposition } } }
  }
  const journal = await payoutJournal(tx, source, id, actor)
  const payout = { journal, at, ...(request.reference && { reference: request.reference }) }
  return { creditIds: source.creditIds, view: { ...view, payout } }
}

export async function record(tx: Writer, grant: Grant, command: ReturnConfirmation, clock: () => Date) {
  // Billing and Books take these locks in the same order. A competing
  // credit, return or payout must finish before we repeat the review.
  await lockRefundSource(tx)
  await lockBooks(tx)
  const saved = await savedReturn(tx, command.id)
  if (saved) return replay(saved, grant, command)
  const { id, request, proof } = command
  const now = clock()
  const prepared = await prepare(tx, grant, request, now)
  const { source, review, approval } = prepared
  if (proof !== review.proof || [source.orderId, source.issueId, ...source.creditIds].includes(id)) conflict()
  const { actor, company, outlet, code } = grant
  const at = now.toISOString()
  const result = await post(tx, prepared, command, actor, at)
  return addReturn(tx, {
    id, company, outlet, order: source.orderId, issue: source.issueId, approval,
    actor, at, receipt: request.receipt, action: request.action, command, ...result,
  }, code)
}
