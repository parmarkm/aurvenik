import { randomUUID } from 'node:crypto'
import type { ReturnConfirmation, ReturnRequest } from '../shared/returns'
import type { StaffIdentity } from '../shared/staff'
import { billingOwner } from './billingFixture'
import { cashier, order, practice } from './posSetup'

export type ReturnTeam = Awaited<ReturnType<typeof practice>>
export type ReturnDesk = ReturnTeam['store']['saleReturns']

export const mixed = { cash: 3000, upi: 7000, card: 8000 }

export async function splitSale(path?: string) {
  const team = await practice(path)
  const { policy } = await team.read()
  const mapping = { ...policy!.mapping, upi: 'AR.UPI', card: 'AR.CARD' }
  await team.save({ kind: 'setup', policy: { ...policy!, mapping } })
  await team.approve()
  const input = { ...order('coffee', 'bread'), tender: mixed }
  const sale = await team.pay(input)
  return { ...team, receipt: sale.number, sale }
}

export function approvalForSale(receipt: number): ReturnRequest {
  return { action: 'approve', receipt, reason: 'quality', disposition: 'quarantined' }
}

export async function reviewedReturn(
  desk: ReturnDesk, request: ReturnRequest, user: StaffIdentity = billingOwner,
): Promise<ReturnConfirmation> {
  const review = await desk.review(request, user)
  return { id: randomUUID(), request: review.request, proof: review.proof, confirmed: true }
}

export async function pendingSale(team: ReturnTeam, receipt: number) {
  const desk = team.store.saleReturns
  const approval = await reviewedReturn(desk, approvalForSale(receipt))
  await desk.confirm(approval, team.owner)
  return reviewedReturn(desk, { action: 'record', receipt, reference: 'SIMULATED-1' }, cashier)
}
