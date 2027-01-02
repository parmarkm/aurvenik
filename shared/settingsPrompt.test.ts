import { expect, test } from 'vitest'
import { sensitiveSettingsPrompt, settingsPrompt } from './settingsPrompt'

test.each([
  ['Set business name to Nu’Ark', { businessName: 'Nu’Ark' }],
  ['Set business address to 3 Main Road', { address: '3 Main Road' }],
  ['Set phone number to +91 91234 56789', { phone: '+91 91234 56789' }],
  ['Remove business phone', { phone: '' }],
  ['Clear address', { address: '' }],
  ['Set default order type to Takeaway', { defaultService: 'Takeaway' }],
  ['Change default service to dine-in.', { defaultService: 'Dine in' }],
])('%s edits one field in General', (prompt, changes) => {
  expect(settingsPrompt(prompt)).toEqual({ task: 'general', action: Object.keys(changes)[0], changes })
})

test.each([
  ['Set receipt footer to Come again!', { footer: 'Come again!' }],
  ['Clear receipt footer', { footer: '' }],
  ['Hide contact details on receipts', { showContact: false }],
  ['Show receipt contact details', { showContact: true }],
])('%s edits only the receipt draft', (prompt, changes) => {
  expect(settingsPrompt(prompt)).toEqual({ task: 'receipt', action: Object.keys(changes)[0], changes })
})

test.each([
  ['Open settings', 'general'], ['Open receipts settings', 'receipt'], ['Open branding settings', 'branding'],
  ['Configure AI', 'ai'], ['Enable AI', 'ai'], ['Open AI settings', 'ai'], ['Test AI connection', 'ai'],
])('%s opens an editor without changing a value', (prompt, task) => {
  expect(settingsPrompt(prompt)).toEqual({ task, action: 'open' })
})

test('logo actions are scoped to a known slot and preview selects the sample format', () => {
  expect(settingsPrompt('Remove the primary logo')).toEqual({ task: 'branding', action: 'removeLogo', slot: 'primaryLogo' })
  expect(settingsPrompt('Choose secondary logo')).toEqual({ task: 'branding', action: 'uploadLogo', slot: 'secondaryLogo' })
  expect(settingsPrompt('Preview thermal receipt')).toEqual({ task: 'branding', action: 'preview', receipt: true })
  expect(settingsPrompt('Preview A4 invoice')).toEqual({ task: 'branding', action: 'preview', receipt: false })
})

test.each([
  'Set phone to orange', 'Set business name to ' + 'X'.repeat(81), 'Set receipt footer to ' + 'X'.repeat(161),
  'Set receipt footer to thank you and save', 'Remove primary logo and save', 'Add a logo from bakery.example',
  'Set receipt footer to https://example.org', 'Set business name to 127.0.0.1', 'Set receipt footer to sk-a1b2c3',
  'Set business address to my password', 'Set API key to 12345', 'Set API to http://localhost:4000',
])('%s stays local without producing an edit', prompt => {
  expect(sensitiveSettingsPrompt(prompt)).toBe(true)
  expect(settingsPrompt(prompt)).toBeUndefined()
})

test('POS navigation stays local and cannot assign a site or confirm a draft', () => {
  for (const text of ['Open POS settings', 'Please show the point of sale settings.']) {
    expect(sensitiveSettingsPrompt(text)).toBe(true)
    expect(settingsPrompt(text)).toEqual({ task: 'general', action: 'open', panel: 'pos' })
  }
  expect(settingsPrompt('Open POS settings and confirm CAF')).toBeUndefined()
})
