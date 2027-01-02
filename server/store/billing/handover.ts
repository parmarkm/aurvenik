import { CompanyError } from '../../../shared/company'
import { handoverApproval, type HandoverApproval } from '../../../shared/preorders/counter'
import type { StaffIdentity } from '../../../shared/staff'
import { decidePreorderAction, deny } from '../preorders'
import { checkSession } from './access'
import { appendHandover, priorHandover } from './handoverRows'
import { reviewHandover } from './pickupStatus'
import { snapshot } from './review'
import { lockBilling, type Writer } from './rows'

function conflict(): never {
  throw new CompanyError('Check pickup again. Confirm the recorded status before releasing any items.', 409)
}

export async function confirmHandover(tx: Writer, clock: () => Date, input: HandoverApproval, user: StaffIdentity) {
  const parsed = handoverApproval.safeParse(input)
  if (!parsed.success) throw new CompanyError('Check the booking and confirm handover in the review.', 400)
  const { id, reference, proof } = parsed.data
  await tx.execute(lockBilling)
  const grant = await decidePreorderAction(tx, user, 'pickup')
  if (!grant) deny()
  const { companyId: company, outletId: outlet } = grant
  const actor = user.username
  const prior = await priorHandover(tx, id)
  if (prior && (prior.actor !== actor || prior.company !== company || prior.outlet !== outlet ||
      prior.proof !== proof || prior.reference !== reference)) conflict()

  const ctx = await snapshot(tx, clock())
  const { booking, issue, status } = await reviewHandover(tx, ctx, reference, user, grant)
  if (!prior) {
    if (!issue || !status.receipt || status.handoverProof !== proof) conflict()
    await appendHandover(tx, { id, booking, issue, company, outlet, actor, proof, reference, receipt: status.receipt, at: ctx.now })
    delete status.handoverProof
    status.handover = false
    status.handedOverAt = ctx.now
  }
  checkSession()
  return status
}
