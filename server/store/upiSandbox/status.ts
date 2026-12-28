import { CompanyError } from '../../../shared/company'
import type { SandboxUpiView } from '../../../shared/upiSandbox'
import type { Attempt, Reader } from './attempts'
import type { Evidence, ReadOutcome } from './provider'

export function verifiedStatus(attempt: Attempt, evidence: Evidence | undefined, now: Date): SandboxUpiView['status'] {
  const end = Date.parse(attempt.expiresAt)
  if (!evidence) return now.getTime() >= end ? 'expired' : 'pending'
  const time = Date.parse(evidence.at)
  if (evidence.reference !== attempt.id || evidence.bill !== attempt.order.operationId ||
      evidence.amount !== attempt.amount || evidence.currency !== attempt.currency ||
      !Number.isFinite(time) || time < Date.parse(attempt.createdAt) || time >= end || time > now.getTime() ||
      !['confirmed', 'failed', 'cancelled'].includes(evidence.outcome)) {
    throw new CompanyError('Sandbox payment details do not match this bill. Review the attempt before proceeding.', 409)
  }
  return evidence.outcome
}

export function view(attempt: Attempt, status: SandboxUpiView['status']): SandboxUpiView {
  const { id, amount, currency, expiresAt } = attempt
  return { id, amount, currency, expiresAt, status }
}

export async function sandboxStatus(read: ReadOutcome, tx: Reader, attempt: Attempt, now: Date) {
  return verifiedStatus(attempt, await read(tx, attempt.id), now)
}
