import { accounts, type Books } from '../../../shared/books'
import { CompanyError } from '../../../shared/company'
import { draftInvoiceSource } from '../billing/draftSource'
import { activePaymentSettings } from '../paymentSettings/counter'
import { draftAllocations, type Reader } from './rows'

export function companyFor({ company }: Books) {
  if (!company) throw new CompanyError('Set up the legal company before recording demand drafts.', 400)
  return company.id
}

export async function draftInvoices(tx: Reader, company: string) {
  const { scope, policy } = await activePaymentSettings(tx)
  const source = await draftInvoiceSource(tx, company)
  const allocation = await draftAllocations(tx, company)
  const eligible = source.invoices.flatMap(({ id, number, outstanding, site }) => {
    const collected = allocation.get(id)
    const available = outstanding - (collected?.held ?? 0) - (collected?.cleared ?? 0)
    return available > 0 && (scope === 'counter' || scope === site) ? [{ id, number, available }] : []
  })
  return { ...source, enabled: policy.demandDraft, eligible }
}

export function banks(books: Books, source: Awaited<ReturnType<typeof draftInvoiceSource>>) {
  const reserved = new Set(Object.values(source.policy ?? {}))
  return accounts(books.entries).filter(account => account.category === 'asset' && !reserved.has(account.code))
    .map(({ code, name }) => ({ code, name }))
}
