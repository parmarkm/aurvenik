import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOperation } from './operations'
import { cartCode, cartPrompt, mentionsCartPrompt, referencedCart } from './cartPrompt'

test('a local prompt identifies a review without confirming or supplying a reason', () => {
  expect(cartPrompt('Show open carts')).toEqual({ action: 'list' })
  expect(cartPrompt(' Recover cart ab12CD34 ')).toEqual({ action: 'recover', code: 'AB12CD34' })
  expect(cartPrompt('Please release cart #0012cd34.')).toEqual({ action: 'release', code: '0012CD34' })
})

test.each([
  'Recover cart', 'Release cart ZZ12CD34', 'Release cart AB12CD34 because abandoned',
  'Release cart AB12CD34 and recover cart FF0234AB', 'Do not release cart AB12CD34',
  'Recover cart AB12CD34 and charge', 'Show open carts then sign out', 'Recover cart 001',
])('keep ambiguous requests local without guessing a cart or action · %s', text => {
  expect(cartPrompt(text)).toBeUndefined()
  expect(mentionsCartPrompt(text)).toBe(true)
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})

test('only an unambiguous short reference selects an open cart', () => {
  const first = { orderId: '01ab23cd-5bde-4714-9d7a-ac710a55b6f6' }
  const next = { orderId: '01ab23cd-5234-48c9-9f0a-9ab772c38a30' }
  const code = cartCode(first.orderId)
  expect(code).toBe('01AB23CD')
  expect(referencedCart([first], code)).toEqual(first)
  expect(referencedCart([first], '01AB23CE')).toBeUndefined()
  expect(referencedCart([first, next], code)).toBeUndefined()
})

test.each([
  ['Show open carts', 'counter', 'read'],
  ['Recover cart AB12CD34', 'counter', 'review'],
  ['Release cart AB12CD34', 'admin', 'review'],
])('%s respects account permissions and bypasses the inference service', (text, access, policy) => {
  expect(localOperation(text)).toMatchObject({ task: 'hold', access, policy })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'hold' })
  expect(checkRoute('/hold', text, 'admin')).toEqual({ invalid: true })
  expect(() => checkRoute('', text, 'chef')).toThrow(/account/)
  if (access === 'admin') expect(() => checkRoute('', text, 'cashier')).toThrow(/account/)
  else expect(checkRoute('', text, 'cashier')).toEqual({ destination: 'hold' })
})
