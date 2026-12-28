import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billingPolicy, billingRows } from '../../../shared/billing'
import { history, lockBilling, type Reader } from './rows'

export async function draftInvoiceSource(tx: Pick<Reader, 'select'>, company: string) {
  const entries = await history(tx, company)
  const byId = new Map(entries.map(entry => [entry.id, entry.document]))
  const invoices = billingRows(entries).flatMap(({ id, number, outstanding }) => {
    const document = byId.get(id)
    if (!document || !number || outstanding === undefined) return []
    return [{ id, number, outstanding, site: document.order.siteId }]
  })
  return { invoices, policy: billingPolicy(entries)?.mapping }
}

export async function lockDraftInvoices(tx: Pick<PgliteDatabase, 'execute'>) {
  await tx.execute(lockBilling)
}
