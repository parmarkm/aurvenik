import { addressFields, addressUses } from '../../../shared/profile/contacts'
import type { Field } from './fields'

const addresses: Field[] = addressUses.flatMap(use => {
  const title = use[0].toUpperCase() + use.slice(1)
  return Object.entries(addressFields).map(([suffix, label]) => ({
    key: use + suffix, group: title + ' address', label: title + ' ' + label,
  }))
})

export const contacts: Field[] = [
  { key: 'phone', label: 'Primary phone', type: 'tel' },
  { key: 'alternate', label: 'Alternate phone', type: 'tel' },
  { key: 'whatsapp', label: 'WhatsApp', type: 'tel' },
  { key: 'email', label: 'Official email', type: 'email' },
  { key: 'accountsEmail', label: 'Accounts email', type: 'email' },
  { key: 'website', label: 'Website', type: 'url' },
  ...addresses,
]
