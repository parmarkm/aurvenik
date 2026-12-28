import { randomUUID } from 'node:crypto'
import type { AdvanceMethod } from '../shared/advances'
import type { RefundCommand } from '../shared/advanceRefunds'
import { advanceBooking, draftAdvance, type BookingSample } from './advanceFixture'
const cashier = { username: 'sam', role: 'cashier' } as const

type Store = Awaited<ReturnType<typeof import('../server/store').openStore>>
export type RefundSample = BookingSample & { store: Store }

export async function receiveAdvance({ store }: RefundSample, booking: string, amount: number, method: AdvanceMethod) {
  const input = draftAdvance(booking, amount, method)
  const { proof } = await store.advances.preview(input, cashier)
  return store.advances.save({ ...input, proof }, cashier)
}

export async function fundedBooking(sample: RefundSample, method: AdvanceMethod = 'cash') {
  const booking = await advanceBooking(sample)
  const receipt = await receiveAdvance(sample, booking.id, 20000, method)
  return { booking, receipt }
}

export const approvalFor = (receipt: string, method: AdvanceMethod = 'cash') => (
  { id: randomUUID(), action: 'approve', receipt, method, reason: 'Order cancelled' } satisfies RefundCommand
)
export const payoutFor = (receipt: string, approval: string) => (
  { id: randomUUID(), action: 'record', receipt, approval } satisfies RefundCommand
)
