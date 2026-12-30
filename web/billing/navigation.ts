import type { BillingView, BillRow } from '../../shared/billing'
import type { BillingIntent } from '../../shared/billingPrompt'

export const endpoint = '/api/company/billing'
export type Guards = { previewSale?: { current: (() => void) | undefined }; mark: (dirty: boolean) => void; block: (busy: boolean) => void }
export type Intent = BillingIntent
export type Scope = { view: BillingView; intent: Intent; open: (intent: Intent) => void }
export const tasks = {
  setup: 'Set up billing', issue: 'New sale', receipt: 'Bill a receipt', preorder: 'New pre-order',
  fulfil: 'Fulfil order', cancel: 'Cancel pre-order', credit: 'Add credit note', debit: 'Add debit note',
}
export type Task = keyof typeof tasks
export type Draft = BillingIntent & { action: Task }
export function editing(intent: Intent): intent is Draft {
  return Object.hasOwn(tasks, intent.action)
}

export const labels: Record<BillRow['kind'], string> = {
  setup: 'Billing terms', issue: 'Sale', credit: 'Credit note', debit: 'Debit note',
  fulfil: 'Fulfilled order', preorder: 'Pre-order', cancel: 'Cancelled order',
}

export function source(row: BillRow) {
  return 'B' + row.revision + (row.number ? ' · ' + row.number : '')
}

export function stamp(time: string) {
  return new Date(time).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short',
  }) + ' IST'
}
