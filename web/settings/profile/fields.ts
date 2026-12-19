import { banks } from './Banks'
import { licences } from './Licences'
import { directors } from './Directors'
import { contacts } from './contactFields'
import type { ProfileSection } from '../../../shared/profile'

export type Field = {
  key: string
  label: string
  type?: 'date' | 'email' | 'tel' | 'url'
  options?: [string, string][]
  group?: string
  required?: boolean
  fixed?: boolean
}

const months: [string, string][] = Array.from({ length: 12 }, (_, month) => [
  String(month + 1).padStart(2, '0'),
  new Date(2026, month, 1).toLocaleDateString('en-IN', { month: 'long' }),
])

const details: Field[] = [
  { key: 'abbreviation', label: 'Abbreviation' },
  { key: 'cin', label: 'CIN' },
  { key: 'pan', label: 'PAN' },
  { key: 'tan', label: 'TAN' },
  { key: 'incorporationDate', label: 'Incorporation date', type: 'date' },
  { key: 'yearStart', label: 'Financial year starts', options: months },
  { key: 'nature', label: 'Nature of business' },
]

export const sections: Record<ProfileSection, { title: string; fields: Field[]; add?: string; hint?: string }> = {
  details: { title: 'Company information', fields: details },
  contacts: { title: 'Addresses and contacts', fields: contacts },
  directors: {
    title: 'Directors and signatories', fields: directors, add: 'Add director',
    hint: 'DIN and appointment date identify this term. Signing stops on the resignation date. Linking staff grants no access.',
  },
  licences: {
    title: 'Tax and licences', add: 'Add licence', fields: licences,
    hint: 'Leave the site blank for company-wide records. Enter a validity date for expiry reminders.',
  },
  banks: {
    title: 'Bank accounts', fields: banks, add: 'Add bank account',
    hint: 'Enter a public merchant reference only. Never enter API keys, PINs or passwords. Account number and IFSC stay fixed.',
  },
  documents: {
    title: 'Documents', fields: [], add: 'Add company document',
    hint: 'Choose a PDF up to 6 MB or an image up to 5 MB. Images are resized and stored as PNG. Versions keep their type and link.',
  },
}
