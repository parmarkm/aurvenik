import { billingPolicy } from '../../../shared/billing'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { advanceHistory } from './advanceRows'
import { history, lockBilling, type Reader } from './rows'

export async function cancelledAdvances(tx: Pick<Reader, 'select'>, company: string, receipt?: string) {
  const entries = await history(tx, company)
  const cancelled = new Set(entries.flatMap(({ change }) => change.kind === 'cancel' ? [change.original] : []))
  const advances = await advanceHistory(tx, company, receipt)
  return { receipts: advances.filter(row => cancelled.has(row.booking)), mapping: billingPolicy(entries)?.mapping }
}

export async function lockRefundSource(tx: Pick<PgliteDatabase, 'execute'>) {
  await tx.execute(lockBilling)
}
