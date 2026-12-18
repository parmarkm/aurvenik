import { materialKey } from '../../../shared/materials'
import { latestSuppliers, type ProcurementEntry, type ProcurementRecord } from '../../../shared/procurement'
import type { MaterialBook } from '../api'
import { accountsFor, accountTotals, type BillAccount } from '../bills/accounts'

export type Profile = ProcurementEntry<'supplier'>
type Source = Pick<MaterialBook, 'bills' | 'settlements'>
export type Supplier = {
  key: string
  name: string
  profile?: Profile
  accounts: BillAccount[]
  totals: ReturnType<typeof accountTotals>
}

export function supplierDirectory(records: ProcurementRecord[], { bills, settlements }: Source) {
  const profiles = new Map(latestSuppliers(records).map(row => [materialKey(row.supplier), row]))
  const grouped = new Map<string, BillAccount[]>()
  for (const account of accountsFor(bills, settlements)) {
    const key = materialKey(account.bill.supplier)
    const group = grouped.get(key) ?? []
    group.push(account)
    grouped.set(key, group)
  }
  // Keep historical bill names discoverable even before someone registers a profile.
  const keys = new Set([...profiles.keys(), ...grouped.keys()])
  return Array.from(keys, key => {
    const profile = profiles.get(key)
    const accounts = grouped.get(key) ?? []
    const name = profile?.supplier ?? accounts[0].bill.supplier
    return { key, name, profile, accounts, totals: accountTotals(accounts) }
  }).sort((a, b) => a.name.localeCompare(b.name))
}

export function supplierStatus(profile?: Profile) {
  if (!profile) return 'Unregistered'
  return profile.active ? 'Active' : 'Inactive'
}

function matches({ name, profile, accounts }: Supplier, query: string) {
  const fields = [name, profile?.contact, profile?.phone, profile?.gstin, profile?.email]
  if (fields.some(value => value && materialKey(value).includes(query))) return true
  if (/^\d+$/.test(query) && profile?.phone?.replace(/\D/g, '').includes(query)) return true
  return accounts.some(({ bill }) => materialKey(bill.invoiceNumber).includes(query))
}

export function searchSuppliers(rows: Supplier[], text: string, filter: string) {
  const query = materialKey(text)
  return rows.filter(row => {
    if (filter === 'Outstanding' && !row.totals.due) return false
    if (filter === 'Supplier credit' && !row.totals.credit) return false
    if (filter === 'Offers credit' && !(row.profile?.active && row.profile.creditDays)) return false
    if (filter && !['Outstanding', 'Supplier credit', 'Offers credit'].includes(filter) && supplierStatus(row.profile) !== filter) return false
    return !query || matches(row, query)
  })
}
