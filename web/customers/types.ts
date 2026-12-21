import type { CustomerIntent } from '../../shared/customerPrompt'
import type { Customer, CustomerRef } from '../../shared/customers'

export type SelectedCustomer = CustomerRef & { display: string }
export type PanelProps = {
  intent?: CustomerIntent
  selected?: SelectedCustomer
  canLink: boolean
  select: (customer?: SelectedCustomer) => void
  clearSelection: () => void
  close: () => void
}

export type Page = CustomerIntent['action']
export type Busy = { busy: boolean; setBusy: (busy: boolean) => void }
export type Change = Busy & { saved: (value: Customer) => void; back: () => void }
export function selection({ id, revision, profile }: Customer): SelectedCustomer {
  return { id, revision, display: Array.from(profile.name)[0] + '… · •••• ' + profile.phone.slice(-4) }
}
