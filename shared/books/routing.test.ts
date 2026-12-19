import { afterEach, expect, test, vi } from 'vitest'
import { askAssistant } from '../../server/assistant'
import { checkRoute } from '../../server/assistant/promptAccess'
import { staffPage } from '../../web/Header'
import { destination } from '../../web/PromptRoute'
import { localOperation, localOnly } from '../operations'
import { promptLibrary } from '../promptExamples'
import { staffRoles } from '../staff'

const examples = [
  ['Show the opening trial balance', 'books.trial', 'read'],
  ['Show trial balance for period starting 2026-04-01', 'books.trial', 'read'],
  ['Lock accounting period starting 2026-04-01', 'books.lock', 'review'],
  ['Reverse entry 6', 'books.reverse', 'review'],
  ['Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50', 'books.journal', 'review'],
  ['Show book entries', 'books.entries', 'read'],
  ['Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000', 'books.opening', 'review'],
  ['Show books history', 'books.history', 'read'],
  ['Show accounting periods', 'books.periods', 'read'],
  ['Open accounting period from 2026-04-01 to 2026-04-30', 'books.period', 'review'],
  ['Show chart of accounts', 'books.chart', 'read'],
  ['Add asset account 1100 Bank', 'books.account', 'review'],
  ['Add equity account 3000 Capital', 'books.account', 'review'],
]

test.each(examples)('Books navigation, prompts and the server agree on Owner access for %s', (text, id, policy) => {
  expect(localOperation(text)).toEqual({ id, task: 'books', policy, access: 'admin' })
  expect(destination.books).toBe('Books')
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'books' })
  expect(() => checkRoute('', text)).toThrow(/account/)
  for (const role of staffRoles) {
    const rows = promptLibrary(role, 0).find(({ group }) => group === 'Books')?.rows ?? []
    expect(rows.some(row => row.text === text && row.policy === policy)).toBe(role === 'admin')
    expect(staffPage(role, destination.books)).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

afterEach(() => vi.unstubAllGlobals())

test('a Books prompt never leaves the application or invokes another workspace proposal', async () => {
  const send = vi.fn()
  const read = vi.fn()
  const config = { baseUrl: 'http://localhost:4000', requiresKey: false, model: 'default' }
  vi.stubGlobal('fetch', send)
  for (const [text] of examples) {
    await expect(askAssistant(text, read, config)).resolves.toEqual({ task: 'books' })
    for (const path of ['/order', '/menu', '/hold', '/recipe', '/batch']) {
      expect(checkRoute(path, text, 'admin')).toEqual({ invalid: true })
    }
  }
  for (const text of ['Post a journal and confirm', 'Debit 5000 125 credit 1100 125',
    'Debit 1100 ₹ 125 Credit 5000 ₹ 125', 'Debit PAY-DUE ₹750 credit OWNER-EQ ₹750',
    'Debit PAY-DUE INR 125.55', 'Add asset account 1000 Director OTP 123456',
    'Add expense account 4500', 'Delete ledger account 1100', 'Show chart of accounts and save']) {
    expect(localOnly(text)).toBe(true)
    expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
    await expect(askAssistant(text, read, config)).rejects.toMatchObject({ statusCode: 422 })
  }
  expect(send).not.toHaveBeenCalled()
  expect(read).not.toHaveBeenCalled()
})

test('a bank account, staff account and ledger account use distinct editors', () => {
  expect(localOperation('Add bank account')?.task).toBe('general')
  expect(localOperation('Show staff accounts')?.task).toBe('staff')
  expect(localOperation('Add ledger account')?.task).toBe('books')
})
