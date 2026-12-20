import type { StaffIdentity } from '../staff'
import type { Decision, TrialBook, TrialContext, TrialRun } from './types'

export class TrialError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409 = 400) { super(message) }
}

export function ensure(condition: unknown, message: string, code?: 400 | 403 | 409): asserts condition {
  if (!condition) throw new TrialError(message, code)
}

export function checkRevision(actual: number, expected: number) {
  ensure(actual === expected, 'This record changed. Reload and review before confirming.', 409)
}

export function requireBakery(actor: StaffIdentity) {
  ensure(actor.username.trim() && ['admin', 'executive-chef', 'chef'].includes(actor.role), 'Bakery access required.', 403)
}

export function requireReviewer(actor: StaffIdentity) {
  ensure(actor.role === 'admin' || actor.role === 'executive-chef', 'Executive Chef or Owner review required.', 403)
}

export function openRun(book: TrialBook, siteId: string, runId: string) {
  const run = book.runs.find(row => row.id === runId && row.siteId === siteId)
  ensure(run, 'Choose a run at this site.', 403)
  ensure(!run.decision, 'This batch is locked. Create another version.', 409)
  return run
}

export function activeTrial(book: TrialBook, siteId: string, runId: string, actor: StaffIdentity): TrialRun {
  requireBakery(actor)
  const run = openRun(book, siteId, runId)
  ensure(run.chef === actor.username, 'Only the assigned chef can record this batch.', 403)
  return run
}

export function stamp({ actor, now }: TrialContext) {
  return { operator: actor.username, at: now }
}

// Database JSON object key order can differ after a restore. Preserve order only in lists.
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_, item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
    }
    return item
  })
}

export function sequence(prefix: string, number: number) {
  return prefix + String(number).padStart(3, '0')
}

export function signedBatch(run: TrialRun, attestation: Omit<Decision, 'snapshot'>, ctx: TrialContext) {
  const evidence = ctx.evidence.filter(item => item.runId === run.id)
  return ctx.digest(canonical({ run, evidence, attestation }))
}
