import { expect, test } from 'vitest'
import { contacts } from './profile/contacts'

test('distinguishes the company addresses and contact purposes', () => {
  const fields = {
    registeredStreet: 'Park Road', corporateCity: 'Pune', correspondenceCountry: 'India', registeredPin: '400001',
    phone: '+91 98765 43210', alternate: '022-12345678', whatsapp: '9876543210',
    email: 'office@example.org', accountsEmail: 'billing@example.org', website: 'https://example.org',
  }
  expect(contacts.parse(fields)).toEqual(fields)
})

test.each([
  { registeredPin: '012345' }, { corporatePin: '123' }, { correspondencePin: 'ABCDEF' },
  { phone: '765' }, { alternate: 'a1234567' }, { whatsapp: '1234567890123456' },
  { email: 'office' }, { accountsEmail: 'x@' }, { website: 'javascript:alert(1)' },
  { website: 'https://owner:secret@example.org' }, { website: 'ftp://example.org' },
  { website: 'https://' }, { receiptAddress: 'Market' },
])('rejects bad private contacts %j', fields => {
  expect(contacts.safeParse(fields).success).toBe(false)
})
