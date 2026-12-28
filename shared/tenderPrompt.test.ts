import { expect, test } from 'vitest'
import { mentionsTenderPrompt, tenderPrompt } from './tenderPrompt'

test('PAY-02E · prefill a split in exact paise through counter review', () => {
  expect(tenderPrompt('Review split checkout with ₹100.05 cash and ₹199.95 UPI')).toEqual({
    method: 'split', allocation: { cash: 10005, upi: 19995 },
  })
  expect(tenderPrompt('Review card checkout')).toMatchObject({ method: 'card' })
})

test.each([
  'Confirm UPI payment',
  'Review split checkout with ₹100 cash and ₹200 UPI and confirm',
  'Review split checkout with ₹100 cash and ₹200 cash',
  'Review split checkout with ₹100.005 cash and ₹200 UPI',
  'Review UPI checkout with payment identifier 123456',
])('PAY-02E · restrict financial prompts to review and decline %s', prompt => {
  expect(mentionsTenderPrompt(prompt)).toBe(true)
  expect(tenderPrompt(prompt)).toBeUndefined()
})
