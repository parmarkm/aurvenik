import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { connectionPrompt } from './connectionPrompt'
import { localOnly, localOperation } from './operations'
import { profilePrompt } from './profilePrompt'
import { documentKinds } from './profile/documents'
import { categories } from './profile/licences'
import { staffPrompt } from './staffPrompt'

test.each(documentKinds)('only presets the document category %s, never an ID, file or record', kind => {
  const prompt = 'Add company document ' + kind
  expect(profilePrompt(prompt)).toEqual({ action: 'edit', section: 'documents', values: { kind } })
  expect(localOnly(prompt)).toBe(true)
  expect(() => checkRoute('', prompt, 'cashier')).toThrow(/account/)
})

test.each(categories)('only presets the licence category %s', kind => {
  const prompt = 'Add ' + kind.replace(/ licence$/, '') + ' licence'
  expect(profilePrompt(prompt)).toEqual({ action: 'edit', section: 'licences', values: { kind } })
  expect(localOperation(prompt)).toMatchObject({ task: 'general', policy: 'review', access: 'admin' })
})

test('clearing a contact applies to the named field only', () => {
  expect(profilePrompt('Clear company alternate phone')).toEqual({
    action: 'edit', section: 'contacts', values: { alternate: '' },
  })
  expect(profilePrompt('Clear company alternate phone and save')).toBeUndefined()
})

test.each([
  ['Show staff permissions for sam', 'open'], ['Explain permissions for sam', 'open'],
  ['Deactivate staff sam', 'disable'], ['Reactivate staff sam', 'enable'],
])('uses the protected staff directory route for %s', (text, action) => {
  expect(staffPrompt(text)).toEqual({ action, username: 'sam' })
  expect(localOperation(text)).toMatchObject({ task: 'staff', access: 'admin', policy: action === 'open' ? 'read' : 'review' })
  expect(localOnly(text)).toBe(true)
  expect(() => checkRoute('', text, 'chef')).toThrow(/account/)
})

test.each([
  ['Disable AI', 'disable'], ['Please enable AI.', 'enable'], ['Test AI model', 'model'],
  ['Test AI connection', 'connection'], ['Test AI workflows', 'workflows'],
])('requires manual review before %s', (text, action) => {
  expect(connectionPrompt(text)).toBe(action)
  expect(localOperation(text)).toMatchObject({ task: 'ai', access: 'admin', policy: 'manual' })
  expect(localOnly(text)).toBe(true)
})

test.each([
  'Disable AI and save', 'Test AI connection at http://localhost:4000', 'Test AI model with key xyz',
  'Reactivate staff sam with password xyz', 'Show permissions for someone then approve', 'Deactivate kim then save',
  'Add company document Bank verification for 123456', 'Add company document PAN and sign',
])('keeps private and unsupported input local (%s)', text => {
  expect(connectionPrompt(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})
