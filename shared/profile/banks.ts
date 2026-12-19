import { z } from 'zod'
import { identifier, line } from './details'

const use = z.enum(['yes', 'no'], { error: 'Choose Yes or No for both default uses.' })
const gateway = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_. -]{1,63}$/, 'Enter a short merchant reference.')
  .refine(text => !/(?:secret|password|bearer|api[_ -]?key|^sk[_-]|token|\b(?:pin|otp)\b)/i.test(text),
    'Use a public merchant reference. Never enter credentials.')

export const banks = z.strictObject({
  bank: line(120).min(1), holder: line(160).min(1), branch: line(120).min(1),
  number: z.string().regex(/^\d{9,18}$/, 'Enter an account number with 9–18 digits.'),
  ifsc: identifier(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Check the 11-character IFSC.'),
  accountType: z.enum(['Current', 'Savings', 'Other'], { error: 'Choose an account type.' }),
  upi: z.string().max(100).regex(/^[a-z0-9][a-z0-9._-]*@[a-z0-9][a-z0-9.-]*$/i, 'Enter a valid UPI ID.').optional(),
  gateway: gateway.optional(),
  collection: use, payment: use,
})

export function maskedAccount(number: string) {
  return '•••• ' + number.slice(-4)
}
