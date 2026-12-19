import { expect, test, vi } from 'vitest'
import { askAssistant } from '../../server/assistant'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOnly } from '../operations'
import { profilePrompt } from '../profilePrompt'

test('bank prompts open an empty editor or masked list without selecting any account', () => {
  expect(profilePrompt('Add bank account')).toEqual({ section: 'banks', action: 'edit' })
  for (const text of ['Show company bank accounts', 'Edit bank account', 'List our bank accounts']) {
    expect(profilePrompt(text)).toEqual({ section: 'banks', action: 'show' })
  }
})

const unsupported = [
  'Add bank account with password test', 'Add bank account 123456789', 'Show account number',
  'Edit bank account 45', 'Set payment account to ABC', 'Approve collection account',
  'Change company phone to OTP 123456', 'Set company UPI to example@upi', 'My VPA is example@upi',
  'Set merchant id to TEST', 'Show payment gateway', 'A/C 1234', 'Netbanking password',
  'ABCD0CAFE01', 'Show IFSC', 'Show CVV', 'Set MPIN', 'Show company bank accounts and save',
]

test.each(unsupported)('bank instructions with unapproved arguments stay local (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(profilePrompt(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})

test('the model never receives bank requests or values', async () => {
  const fetch = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', fetch)
  try {
    await expect(askAssistant('Add bank account', vi.fn(), config)).resolves.toEqual({ task: 'general' })
    for (const text of unsupported) {
      await expect(askAssistant(text, vi.fn(), config)).rejects.toMatchObject({ statusCode: 422 })
    }
    expect(fetch).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})
