import type { CustomerIntent } from '../../shared/customerPrompt'
import type { Customer, CustomerRef } from '../../shared/customers'

// Default responses contain the initial and last four phone digits only.
// Editing requires a fresh, authorised read of the full record.
export type CustomerSummary = Pick<Customer, 'id' | 'revision' | 'verifiedAt'> & {
  profile: Pick<Customer['profile'], 'name' | 'phone' | 'contact' | 'campaign'>
}
export type SelectedCustomer = CustomerRef & { display: string }
export type PanelProps = {
  intent?: CustomerIntent
  owner?: boolean
  erase?: boolean
  selected?: SelectedCustomer
  member?: boolean
  canLink: boolean
  select: (customer?: SelectedCustomer) => void
  clearSelection: () => void
  close: () => void
}

export type Page = CustomerIntent['action']
export type PrivatePage = Page | 'erase'
export type Busy = { busy: boolean; setBusy: (busy: boolean) => void }
export type Change = Busy & { saved: (value: Customer) => void; back: () => void }
export function selection({ id, revision, profile }: CustomerSummary): SelectedCustomer {
  return { id, revision, display: Array.from(profile.name)[0] + '… · •••• ' + profile.phone.slice(-4) }
}
