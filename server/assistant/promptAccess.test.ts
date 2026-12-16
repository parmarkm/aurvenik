import { expect, test, vi } from 'vitest'
import { checkedAnswer, checkRoute, salesReader } from './promptAccess'

test('local operations must match the operator even when the workspace itself is shared', () => {
  expect(checkRoute('', 'Show pending waste', 'chef')).toEqual({ destination: 'batch' })
  expect(() => checkRoute('', 'Approve waste report #1 for batch 1', 'chef')).toThrow(/account/)
  expect(() => checkRoute('', 'Set trading day cutoff to 01:00', 'cashier')).toThrow(/account/)
  expect(() => checkRoute('', 'Approve packaging Bread bag', 'chef')).toThrow(/account/)
  expect(checkRoute('', 'Approve packaging Bread bag', 'admin')).toEqual({ destination: 'inventory' })
  expect(checkRoute('', 'Enable AI', 'admin')).toEqual({ destination: 'ai' })
})

test('only the recipe service accepts local recipe edits and no other tool forwards them', () => {
  const packaging = 'Set packaging for Sourdough Loaf to 1 Bread bag per unit'
  expect(checkRoute('/recipe', packaging, 'chef')).toEqual({ recipe: true })
  expect(checkRoute('/recipe', 'Set recipe yield for Sourdough Loaf to 2 units', 'chef')).toEqual({ recipe: true })
  expect(checkRoute('/batch', packaging, 'chef')).toEqual({ invalid: true })
  expect(checkRoute('/recipe', 'Show recipe for Pineapple Cake', 'chef')).toEqual({ invalid: true })
})

test('shortage prompts stay within night close and enforce the decision permission', () => {
  const review = 'Confirm shortage #1 as missing'
  expect(checkRoute('', 'Show stock shortages', 'cashier')).toEqual({ destination: 'closing' })
  expect(() => checkRoute('', 'Show stock shortages', 'chef')).toThrow(/account/)
  expect(() => checkRoute('', review, 'cashier')).toThrow(/account/)
  expect(checkRoute('', review, 'admin')).toEqual({ destination: 'closing' })
  expect(checkRoute('/order', review, 'admin')).toEqual({ invalid: true })
  expect(checkRoute('/batch', 'Mark shortage #0 as found', 'admin')).toEqual({ invalid: true })
})

test.each(['Set business phone to 123456', 'Here is my API key', 'Reset password for owner', 'Open AI settings'])(
  'private prompts cannot be passed to the order model (%s)', text => {
    expect(checkRoute('/order', text, 'admin')).toEqual({ invalid: true })
  },
)

test('classifying a prompt cannot grant access to sales or production', () => {
  const read = vi.fn()
  expect(() => salesReader('chef', read)()).toThrow(/counter staff/)
  expect(read).not.toHaveBeenCalled()
  const answer = { task: 'batch' } as const
  expect(checkedAnswer(answer, 'Show plan P000001', 'cashier')).toEqual(answer)
  expect(() => checkedAnswer(answer, 'Plan 10 loaves', 'cashier')).toThrow(/access/)
})
