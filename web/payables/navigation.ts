import type { PayableIntent } from '../../shared/payablePrompt'
import type { PayableBook, PayableChange } from '../../shared/payables'

export type Intent = PayableIntent & { billId?: string; receiptId?: string; advanceId?: string }
export type Guards = { mark: (dirty: boolean) => void; block: (busy: boolean) => void }
export type Scope = { book: PayableBook; intent: Intent; open: (next: Intent) => void }
export type Bill = PayableBook['bills'][number]
export type Action = PayableChange['action']
export const sections = {
  overview: 'Overview', statement: 'Statement', unbilled: 'Unbilled', itc: 'Input tax', history: 'History',
}

export const actions: Record<Action, string> = {
  setup: 'Set up payable accounts', accrue: 'Accrue delivery', postBill: 'Post supplier invoice',
  advance: 'Record advance', applyAdvance: 'Apply advance', payment: 'Record payment', credit: 'Credit note',
  debit: 'Debit note', return: 'Return goods', reviewITC: 'Review ITC', claimITC: 'Claim ITC',
  reverseITC: 'Reverse ITC', reclaimITC: 'Reclaim ITC',
}

export function draft(intent: Intent): intent is Intent & { action: Action } {
  return Object.hasOwn(actions, intent.action)
}

export function home(action: Action): keyof typeof sections {
  if (action === 'accrue') return 'unbilled'
  if (action.endsWith('ITC')) return 'itc'
  if (action === 'setup') return 'overview'
  return 'statement'
}

export function sameName(a: string, b: string) {
  const key = (s: string) => s.trim().normalize('NFKC').replace(/\s+/g, ' ').toLowerCase()
  return key(a) === key(b)
}
