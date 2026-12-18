import { expect, test, vi } from 'vitest'
import { askAssistant } from '../server/assistant'
import { checkRoute } from '../server/assistant/promptAccess'
import { batchAction } from './batchAction'
import { localOperation } from './operations'
import { promptLibrary } from './promptExamples'
import { staffRoles } from './staff'
import { stockPrompt } from './stockPrompt'

const receipt = 'Receive 4 expired units from batch 1 at outlet'
const returned = 'Return 3 expired units from batch 1 to bakery'
const configs = [
  { text: receipt, location: 'outlet', quantity: 4, access: 'receive', roles: ['admin', 'cafe', 'cashier', 'receiving-helper'] },
  { text: returned, location: 'bakery', quantity: 3, access: 'dispatch', roles: ['admin', 'executive-chef', 'chef', 'dispatch-helper'] },
]

test.each(configs)('opens a local, role-checked review for $text', ({ text, location, quantity, access, roles }) => {
  const expected = { action: 'expiredTransfer', quantity, location, number: 1 }
  expect(stockPrompt(text)).toEqual(expected)
  expect(stockPrompt(text.replace('batch 1', 'batch #0001') + '.')).toEqual(expected)
  expect(batchAction(text)).toBeUndefined()
  expect(localOperation(text)).toEqual({ id: 'stock.expiredTransfer', task: 'batch', access, policy: 'review' })
  for (const role of staffRoles) {
    const examples = promptLibrary(role, 0).find(group => group.group === 'Transfers')!.rows
    expect(examples.some(row => row.text === text && row.policy === 'review')).toBe(roles.includes(role))
    if (roles.includes(role)) expect(checkRoute('', text, role)).toEqual({ destination: 'batch' })
    else expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
  expect(checkRoute('/batch', text, 'admin')).toEqual({ invalid: true })
})

test('the stock prompt accepts one unit and leaves ordinary receipt and expiry views alone', () => {
  expect(stockPrompt('  Return 1  EXPIRED unit from batch #1 to the bakery? ')).toEqual({
    action: 'expiredTransfer', quantity: 1, location: 'bakery', number: 1,
  })
  expect(localOperation('Receive 4 units from batch #1')).toMatchObject({ id: 'transfer.receive' })
  expect(localOperation('Show expired batches')).toMatchObject({ task: 'dashboard', policy: 'read' })
})

test.each([
  'Receive 0 expired units from batch 1 at outlet', 'Return 1000 expired units from batch 1 to bakery',
  'Receive 1 expired unit from batch #0 at outlet', 'Return 1 expired unit from batch 2147483648 to bakery',
  'Receive 2.5 expired units from batch 1 at outlet', 'Return 1 expired unit from batch 1 to outlet',
  'Receive 2 expired units from batch 1 at bakery', 'Receive 2 expired units from batch 1',
  'Receive 4 units of expired stock from batch 1 at outlet', receipt + ' and approve waste report 1', returned + ' and sell',
])('declines incomplete or ambiguous expired movements locally · %s', async text => {
  expect(localOperation(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
  expect(checkRoute('/batch', text, 'admin')).toEqual({ invalid: true })
  const config = { baseUrl: 'http://127.0.0.1:1', requiresKey: true, model: 'default' }
  await expect(askAssistant(text, vi.fn(), config)).rejects.toMatchObject({ statusCode: 422 })
})
