import type { StaffIdentity } from '../shared/staff'
import { AsyncLocalStorage } from 'node:async_hooks'

const actor = new AsyncLocalStorage<string>()

export function asOperator(username: string, next: () => void) {
  actor.run(username, next)
}

export function currentOperator() {
  return actor.getStore()
}

export type StockApproval = {
  user: StaffIdentity
  duty: 'dispatch' | 'productReceipt' | 'materialReceipt' | 'shortage' | 'settlement' | 'employee'
  number?: number
  current: () => boolean
}

const approvals = new AsyncLocalStorage<StockApproval | undefined>()

export function asApproval<T>(approval: StockApproval | undefined, work: () => T): T {
  return approvals.run(approval, work)
}

export function currentApproval() {
  return approvals.getStore()
}

// Protect long-running private imports and confirmations across account switches.
const session = new AsyncLocalStorage<() => boolean>()

export function withSessionCheck(check: () => boolean, next: () => void) {
  session.run(check, next)
}

export function sessionCurrent() {
  return session.getStore()?.() ?? true
}
