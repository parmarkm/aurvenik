import { expect, test } from 'vitest'
import type { Attempt } from './attempts'
import type { Evidence } from './provider'
import { verifiedStatus } from './status'

const now = new Date('2026-12-21T12:00:05Z')
const attempt = {
  id: 'qr-1', amount: 12000, currency: 'INR', order: { operationId: 'bill-1' },
  createdAt: '2026-12-21T12:00:00Z', expiresAt: '2026-12-21T12:01:00Z',
} as Attempt
const evidence: Evidence = {
  reference: 'qr-1', bill: 'bill-1', amount: 12000, currency: 'INR',
  outcome: 'confirmed', at: '2026-12-21T12:00:01Z', actor: 'test-owner',
}

test('PAY-06B provider evidence must match bill, reference, amount, currency and timing', () => {
  expect(verifiedStatus(attempt, evidence, now)).toBe('confirmed')
  for (const mismatch of [
    { reference: 'qr-2' }, { bill: 'bill-2' }, { amount: 11999 }, { currency: 'USD' },
    { at: 'invalid' }, { at: '2026-12-21T12:00:06Z' }, { at: attempt.expiresAt },
  ]) {
    expect(() => verifiedStatus(attempt, { ...evidence, ...mismatch }, now)).toThrow(/do not match/)
  }
})
