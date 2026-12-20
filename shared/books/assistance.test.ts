import { expect, test } from 'vitest'
import { checkRoute } from '../../server/assistant/promptAccess'
import { localOperation, localOnly } from '../operations'
import { bookPrompt } from './prompt'

const lines = 'debit 5000 125.50 debit 5010 ₹25 credit 1100 150.50'
const journal = 'Create journal on 2026-04-06 ' + lines

test.each([
  ['journal', journal], ['opening', 'Open balances on 2026-04-06 ' + lines],
])('keeps every %s line and the narration editable, in order', (action, text) => {
  const prompt = text + ' narration Supplies'
  const fields = {
    date: '2026-04-06', narration: 'Supplies', count: '3',
    side1: 'debit', code1: '5000', amount1: '125.50',
    side2: 'debit', code2: '5010', amount2: '25',
    side3: 'credit', code3: '1100', amount3: '150.50',
  }
  expect(bookPrompt(prompt)).toEqual({ action, fields })
  expect(bookPrompt(prompt)).toEqual(bookPrompt(prompt))
  expect(localOperation(prompt)).toEqual({ id: 'books.' + action, task: 'books', access: 'admin', policy: 'review' })
  expect(() => checkRoute('', prompt, 'executive-chef')).toThrow(/account/)
})

test('preserves the reversal target, date and reasons until explicit review', () => {
  expect(bookPrompt('Reverse entry 6 on 2026-04-07 reason Duplicate')).toEqual({
    action: 'reverse', fields: { original: '6', date: '2026-04-07', reason: 'Duplicate' },
  })
  expect(bookPrompt('Lock accounting period starting 2026-04-01 reason Checked')).toEqual({
    action: 'lock', fields: { start: '2026-04-01', reason: 'Checked' },
  })
})

test('trial explanations require explicit account and scope, and are read only', () => {
  const request = 'Explain ledger account b-10 for period starting 2026-04-01'
  expect(bookPrompt(request)).toEqual({ action: 'trial', fields: { code: 'B-10', scope: '2026-04-01' } })
  expect(localOperation(request)).toEqual({ id: 'books.trial', task: 'books', access: 'admin', policy: 'read' })
  expect(bookPrompt('Show ledger account 1100 for opening balances')?.fields).toEqual({ code: '1100', scope: 'opening' })
})

test.each([
  journal + ' then approve', journal + ' credit 4000', journal + ' or credit 1200 30',
  journal + ' narration OTP 123456', journal + ' narration Missing debit 4500 50',
  'Reverse entry 5 on 2026-04-07 reason test and save', 'Reverse entry 5 reason PIN 9876',
  'Lock accounting period starting 2026-04-01 reason IFSC ABC1234',
  'Explain ledger account 1100', 'Explain ledger account 1100 or 3000 for opening balances',
])('refuses ambiguous, unsafe or incomplete Books detail locally (%s)', prompt => {
  expect(bookPrompt(prompt)).toBeUndefined()
  expect(localOnly(prompt)).toBe(true)
  expect(checkRoute('', prompt, 'admin')).toEqual({ invalid: true })
})
