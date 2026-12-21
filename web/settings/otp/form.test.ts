import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { OtpView } from '../../../shared/otpSettings'
import { dirty, initialFields, needsToken, prepare } from './form'

const view: OtpView = { enabled: true, url: 'https://gateway.example.com/send', revision: 5, hasToken: true }
const disabled: OtpView = { enabled: false, url: '', revision: 1, hasToken: false }

test('OTP-02 · prompted setup and manual enabling both require an endpoint and secret', () => {
  const start = initialFields(disabled, 'enable')
  expect(start).toEqual(initialFields(disabled, 'configure'))
  expect(dirty(disabled, start)).toBe(true)
  expect(prepare(disabled, start, randomUUID()).success).toBe(false)
  expect(prepare(disabled, { ...start, url: view.url }, randomUUID()).success).toBe(false)
  expect(prepare(disabled, { ...start, url: view.url, token: randomUUID() }, randomUUID()).success).toBe(true)
})

test('OTP-03 · allow token reuse only for the unchanged saved endpoint', () => {
  const fields = initialFields(view)
  expect(dirty(view, fields)).toBe(false)
  expect(needsToken({ ...view, revision: 0 }, view.url)).toBe(true)
  expect(needsToken(view, view.url)).toBe(false)
  const changed = { ...fields, url: view.url + '/other' }
  expect(prepare(view, changed, randomUUID()).success).toBe(false)
  expect(prepare(view, { ...changed, token: randomUUID() }, randomUUID()).success).toBe(true)
  expect(prepare(view, fields, randomUUID()).data).not.toHaveProperty('token')
})

test('OTP-04 · a disable request excludes all gateway details', () => {
  const operationId = randomUUID()
  const draft = initialFields(view, 'disable')
  expect(draft).toEqual({ enabled: false, url: '', token: '' })
  const command = prepare(view, { ...draft, url: view.url, token: randomUUID() }, operationId)
  expect(command.data).toEqual({ operationId, revision: view.revision, enabled: false })
})
