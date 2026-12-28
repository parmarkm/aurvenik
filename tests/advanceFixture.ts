import { randomUUID } from 'node:crypto'
import type { AdvanceDraft, AdvanceMethod } from '../shared/advances'
import { walkIn, type setupBilling } from './billingFixture'

export type BookingSample = Pick<Awaited<ReturnType<typeof setupBilling>>, 'read' | 'save' | 'cafe'>

export async function advanceBooking(sample: BookingSample, settlement: 'cash' | 'credit' = 'cash', configured = true) {
  const { policy } = await sample.read()
  if (configured && policy) await sample.save({
    kind: 'setup', policy: { mapping: { ...policy.mapping, advance: 'AR.ADVANCE', upi: 'AR.UPI' }, terms: { ...policy.terms, advance: 'booking' } },
  })
  const order = walkIn(sample.cafe.id)
  const buyer = { name: 'Practice Buyer', address: 'Example Road', state: '27', pin: '411001' }
  return sample.save({ kind: 'preorder', order: {
    ...order, settlement, buyer, consent: 'DPDP-1',
    lines: [{ ...order.lines[0], quantity: 5, discount: 10000 }],
  }, readyAt: '2026-12-22T09:00:00.000Z' })
}

export function draftAdvance(booking: string, amount = 20000, method: AdvanceMethod = 'cash'): AdvanceDraft {
  return { id: randomUUID(), booking, amount, method }
}
