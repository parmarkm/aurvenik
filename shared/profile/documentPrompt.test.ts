import { expect, test, vi } from 'vitest'
import { askAssistant } from '../../server/assistant'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly, localOperation } from '../operations'
import { profilePrompt } from '../profilePrompt'

const extract = 'Extract the company details from this incorporation certificate'

test.each([
  extract, 'Extract company details from the certificate of incorporation', 'Read this incorporation certificate',
  'Scan certificate of incorporation', 'Please extract company information from our incorporation certificate.',
])('starts only local certificate reading for %s', text => {
  expect(localOnly(text)).toBe(true)
  expect(profilePrompt(text)).toEqual({ section: 'documents', action: 'show', filter: 'extract' })
  expect(localOperation(text)?.id).toBe('profile.extract')
})

test('selecting documents and starting an upload require no path or identifier', () => {
  expect(profilePrompt('Show company documents')).toEqual({ section: 'documents', action: 'show' })
  expect(profilePrompt('Add company document')).toEqual({ section: 'documents', action: 'edit' })
})

test.each([
  ['director signature', 'Signature'], ['company logo', 'Company logo'],
  ['company seal', 'Company seal'], ['payment QR', 'Payment QR'], ['payment QR code', 'Payment QR'],
])('prefills only the private evidence category for %s', (name, kind) => {
  const text = 'Add ' + name
  expect(localOnly(text)).toBe(true)
  expect(profilePrompt(text)).toEqual({ section: 'documents', action: 'edit', values: { kind } })
  expect(localOperation(text)?.id).toBe('profile.documents')
})

test.each(['Upload primary logo', 'Remove secondary logo'])('preserves receipt branding for %s', text => {
  expect(profilePrompt(text)).toBeUndefined()
  expect(localOperation(text)?.task).toBe('branding')
})

const unsupported = [
  'Add company logo from https://example.com', 'Show documents for director Asha', 'Apply director signature',
  'Add director signature for Asha Rao', 'Download board resolution', 'Send payment QR to customer',
  'Attach company document /tmp/secret.pdf', extract + ' and save', 'Upload payment QR for account 23',
]

test.each(unsupported)('rejects unknown document details locally (%s)', text => {
  expect(profilePrompt(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})

test('keeps certificate and evidence requests away from inference', async () => {
  const fetch = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', fetch)
  try {
    await expect(askAssistant(extract, vi.fn(), config)).resolves.toEqual({ task: 'general' })
    for (const text of unsupported) {
      await expect(askAssistant(text, vi.fn(), config)).rejects.toMatchObject({ statusCode: 422 })
    }
    expect(fetch).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})
