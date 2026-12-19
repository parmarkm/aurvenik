import { expect, test } from 'vitest'
import { banks, maskedAccount } from './profile/banks'

const account = {
  bank: 'Example Bank', branch: 'Mumbai', holder: 'Example Foods', number: '001234567890',
  ifsc: 'test0000123', accountType: 'Current', upi: 'practice@bank', gateway: 'Practice merchant',
  collection: 'yes', payment: 'no',
}

test('a bank record preserves leading zeros, normalises IFSC and masks lists', () => {
  const result = banks.parse(account)
  expect(result.ifsc).toBe('TEST0000123')
  expect(result.number).toBe('001234567890')
  expect(maskedAccount(result.number)).toBe('•••• 7890')
})

test.each([
  { number: '123' }, { number: '00123456789A' }, { ifsc: 'TEST1234567' },
  { upi: 'account' }, { accountType: 'unknown' }, { gateway: 'apiKey xyz' }, { gateway: 'sk_live_example' },
  { token: 'example' }, { collection: 'y' }, { payment: undefined },
])('rejects invalid bank data %j', fields => {
  expect(banks.safeParse({ ...account, ...fields }).success).toBe(false)
})
