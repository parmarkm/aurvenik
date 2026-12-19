import { expect, test } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly, localOperation } from '../operations'
import { profilePrompt } from '../profilePrompt'

const show = { section: 'licences', action: 'show' }
const add = { section: 'licences', action: 'edit' }

test.each([
  ['the bakery', 'bakery'], ['café', 'cafe'], ['the cafe', 'cafe'], ['site BAK', 'BAK'], ['BAK', 'BAK'],
  ['site cafe', 'CAFE'], ['site bakery', 'BAKERY'], ['site ca-1', 'CA-1'],
])('preserves the requested GSTIN site or activity for %s', (target, site) => {
  const text = 'Which GSTIN applies to ' + target + '?'
  expect(profilePrompt(text)).toEqual({ ...show, filter: 'gst', site })
  expect(localOperation(text)?.id).toBe('profile.show.licences')
})

test('licence filters are read-only, and editing does not infer registration status', () => {
  expect(profilePrompt('Show all company registrations')).toEqual(show)
  expect(profilePrompt('Show company licences')).toEqual(show)
  expect(profilePrompt('Add licence')).toEqual(add)
  expect(profilePrompt('Add FSSAI licence')).toEqual({ ...add, values: { kind: 'FSSAI' } })
  expect(profilePrompt('Identify missing statutory information in our company profile')).toEqual({ ...show, filter: 'gaps' })
})

test.each([1, 60, 365])('passes an explicit %i-day window for the local report', days => {
  const text = 'Which licences are expiring in the next ' + days + ' days?'
  expect(profilePrompt(text)).toEqual({ ...show, filter: 'expiry', days })
})

test.each([
  'Which licences are expiring in the next 0 days?', 'Which licences are expiring in the next 366 days?',
  'Which GSTIN applies to BAK or CAF?', 'Verify GSTIN', 'Add GST licence', 'Add licence and approve',
  'Change tax registration', 'Add FSSAI licence to bakery', 'Show all company registrations then delete',
])('keeps unsupported registration requests local without applying changes (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(profilePrompt(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})
