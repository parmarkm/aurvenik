import { expect, test, vi } from 'vitest'
import { askAssistant } from '../server/assistant'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOnly, localOperation } from './operations'
import { profilePrompt } from './profilePrompt'
import { promptLibrary } from './promptExamples'
import { staffRoles } from './staff'

const edit = 'Set company abbreviation to EFP'
const show = 'Show company profile'

test.each([
  [show, 'profile.show.details', 'read'],
  [edit, 'profile.details', 'review'],
  ['Add company document', 'profile.documents', 'review'],
  ['Show company documents', 'profile.show.documents', 'read'],
  ['Extract the company details from this incorporation certificate', 'profile.extract', 'read'],
  ['Add director signature', 'profile.documents', 'review'],
  ['Add payment QR', 'profile.documents', 'review'],
  ['Add company logo', 'profile.documents', 'review'],
  ['Add company seal', 'profile.documents', 'review'],
  ['Add bank account', 'profile.banks', 'review'],
  ['Show company bank accounts', 'profile.show.banks', 'read'],
  ['Show all company registrations', 'profile.show.licences', 'read'],
  ['Show company licences', 'profile.show.licences', 'read'],
  ['Add licence', 'profile.licences', 'review'],
  ['Add FSSAI licence', 'profile.licences', 'review'],
  ['Which GSTIN applies to the bakery?', 'profile.show.licences', 'read'],
  ['Which licences are expiring in the next 60 days?', 'profile.show.licences', 'read'],
  ['Identify missing statutory information in our company profile', 'profile.show.licences', 'read'],
  ['Add director Asha Rao', 'profile.directors', 'review'],
  ['Show directors', 'profile.show.directors', 'read'],
  ['Edit director', 'profile.show.directors', 'read'],
  ['Show authorised signatories', 'profile.show.directors', 'read'],
  ['Show company contacts', 'profile.show.contacts', 'read'],
  ['Set company phone to 9876543210', 'profile.contacts', 'review'],
])('only the Owner can open %s', (text, id, policy) => {
  expect(localOperation(text)).toEqual({ task: 'general', access: 'admin', policy, id })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'general' })
  expect(checkRoute('/order', text, 'admin')).toEqual({ invalid: true })
  for (const role of staffRoles) {
    const visible = promptLibrary(role, 0).flatMap(group => group.rows).some(row => row.text === text && row.policy === policy)
    expect(visible).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each([
  ['abbreviation to EFP', 'abbreviation', 'EFP'],
  ['CIN to u12345mh2025ptc123456', 'cin', 'U12345MH2025PTC123456'],
  ['PAN to aaaca1234a', 'pan', 'AAACA1234A'],
  ['TAN to abcd12345e', 'tan', 'ABCD12345E'],
  ['incorporation date to 2026-02-01', 'incorporationDate', '2026-02-01'],
  ['nature of business to Bakery and café', 'nature', 'Bakery and café'],
  ['financial year start to April', 'yearStart', '04'],
])('sets just one editable company detail for %s', (request, key, value) => {
  expect(profilePrompt('Please set company ' + request)).toEqual({ section: 'details', action: 'edit', values: { [key]: value } })
})

test.each([
  edit + ' and save', edit + '\nconfirm', 'Change company constructor to test', 'Set company TAN to secret',
  'Set company phone to 9876543210 and save', 'Set company PIN to 123456', 'Set company registered PIN to 1234',
  'Set company email to secret password', 'Set company address to Main Road', 'Show correspondence contacts',
  'Edit director Asha Rao', 'Add director Asha Rao and save', 'Add director Sam or Leo',
  'Add director Asha with DIN 12345678', 'Add director Asha as signatory', 'Remove director',
  'Add company with password', 'Show bank PIN', 'Director DIN', '9876 5432', 'AAACA1234A',
  'abcd 12345 e', 'U12345MH2025PTC123456', 'example@bank', 'ABCD0AB1234', 'CIN?', 'Check signature',
])('keeps unsupported profile instructions and private data local (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(profilePrompt(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})

test('profile requests do not call inference', async () => {
  const fetch = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', fetch)
  try {
    await expect(askAssistant(edit, vi.fn(), config)).resolves.toEqual({ task: 'general' })
    await expect(askAssistant('AAACA1234A', vi.fn(), config)).rejects.toMatchObject({ statusCode: 422 })
    expect(fetch).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})

test.each([
  ['phone', 'phone', '9876543210'],
  ['alternate phone', 'alternate', '9876543211'],
  ['WhatsApp', 'whatsapp', '9876543212'],
  ['official email', 'email', 'hello@example.org'],
  ['accounts email', 'accountsEmail', 'accounts@example.org'],
  ['website', 'website', 'https://example.org'],
  ['registered office street', 'registeredStreet', '12 Café Road'],
  ['registered city', 'registeredCity', 'Pune'],
  ['registered office PIN', 'registeredPin', '411001'],
  ['corporate district', 'corporateDistrict', 'Pune'],
  ['corporate state', 'corporateState', 'Maharashtra'],
  ['correspondence country', 'correspondenceCountry', 'India'],
])('sets the private company %s without touching receipt settings', (field, key, value) => {
  const text = 'Set company ' + field + ' to ' + value
  expect(profilePrompt(text)).toEqual({ section: 'contacts', action: 'edit', values: { [key]: value } })
  expect(localOperation(text)?.id).toBe('profile.contacts')
  expect(localOnly(text)).toBe(true)
})

test('director requests prefill only the name, leaving existing records and authority for Owner selection', () => {
  expect(profilePrompt('Add director')).toEqual({ section: 'directors', action: 'edit' })
  expect(profilePrompt('Add director Asha Rao')).toEqual({ section: 'directors', action: 'edit', values: { name: 'Asha Rao' } })
  expect(profilePrompt('Add director आशा राव')?.values).toEqual({ name: 'आशा राव' })
  expect(profilePrompt('Edit director')).toEqual({ section: 'directors', action: 'show' })
  expect(profilePrompt('Show directors')).toEqual({ section: 'directors', action: 'show' })
  expect(profilePrompt('Show authorised signatories')).toEqual({ section: 'directors', action: 'show', filter: 'signatories' })
})

test('an explicit product barcode does not hide other private values in a request', () => {
  expect(localOnly('Add barcode 00123456')).toBe(false)
  expect(localOnly('Add barcode 00123456 with account number 111122223333')).toBe(true)
  expect(localOnly('Assign barcode 00123456 to 9876543210')).toBe(true)
  expect(localOnly('My number is 00123456')).toBe(true)
})

test('a complete numbered receipt request stays available and does not exempt mixed data', () => {
  expect(localOnly('Reprint today’s bill number 0001 please!')).toBe(false)
  expect(localOnly('Show receipt number 0001 please')).toBe(false)
  expect(localOnly('Show receipt number 0001 please with account number 23456789')).toBe(true)
  expect(localOnly('Show receipt number 9876543210')).toBe(true)
  expect(localOnly('Reprint bill number 0001 with ABCD0AB1234')).toBe(true)
})
