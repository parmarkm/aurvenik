import { expect, test, vi } from 'vitest'
import { askAssistant } from '../server/assistant'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOnly, localOperation } from './operations'
import { promptLibrary } from './promptExamples'
import { registrationPrompt } from './registrationPrompt'
import { staffRoles } from './staff'

const number = '27ABCDE1234F1Z5'
const registered = 'Record site BAK as registered with GSTIN ' + number + ' from 2026-04-01 through 2027-03-31'
const unregistered = 'Record site BAK as unregistered from 2026-04-01 through 2027-03-31'

test('a prompt records only the stated status and dates in the draft', () => {
  const period = { code: 'BAK', from: '2026-04-01', through: '2027-03-31' }
  expect(registrationPrompt(registered.toLowerCase())).toEqual({ ...period, status: 'registered', gstin: number })
  expect(registrationPrompt(unregistered)).toEqual({ ...period, status: 'unregistered', gstin: '' })
  expect(registrationPrompt('Record site CAF as registered')).toEqual({
    code: 'CAF', status: 'registered', gstin: '', from: '', through: '',
  })
})

test.each([registered, unregistered])('only the Owner can open this local review for %s', text => {
  expect(localOperation(text)).toEqual({ task: 'general', access: 'admin', policy: 'review', id: 'company.recordRegistration' })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'general' })
  expect(checkRoute('/order', text, 'admin')).toEqual({ invalid: true })
  for (const role of staffRoles) {
    const visible = promptLibrary(role, 0).flatMap(group => group.rows).some(row => row.text === text)
    expect(visible).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each([
  registered + ' and save', unregistered + ' and confirm', 'Record site CAF as unknown',
  'Record site CAF as unregistered with GSTIN ' + number, 'Record site BAK or CAF as registered',
  'Show GST totals', 'Verify G.S.T.I.N.', 'What is today’s IGST?', 'Claim CGST and SGST', 'Show ＧＳＴＩＮ',
  'Set business name to ' + number, '27 abcde 1234 f 1z5', number, 'Check tax registration number',
])('sensitive and incomplete registration prompts stay out of unrelated tools (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(registrationPrompt(text)).toBeUndefined()
  for (const path of ['', '/batch', '/recipe', '/menu', '/order', '/hold']) {
    expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
  }
})

test('no model call for a registration review or a pasted identifier', async () => {
  const fetch = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', fetch)
  try {
    await expect(askAssistant(registered, vi.fn(), config)).resolves.toEqual({ task: 'general' })
    await expect(askAssistant(number, vi.fn(), config)).rejects.toMatchObject({ statusCode: 422 })
    expect(fetch).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals() }
})
