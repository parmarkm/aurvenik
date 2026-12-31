import { expect, test } from 'vitest'
import { cardId, resolveMember, type MemberRecord } from './index'

const primary: MemberRecord = {
  card: 'NUARK-AB123456', primaryCard: 'NUARK-AB123456', verifiedMobile: '+919876543210',
  status: 'active', revision: 1, familyRevision: 3,
}
const member = { ...primary, card: 'NUARK-A7K92P', verifiedMobile: '+12025550103' }
const lookup = { method: 'id', value: member.card } as const

test('OB-03B-01 · stable individual identity across inputs, without exposing the beneficiary', () => {
  const rows = Object.freeze([primary, member])
  const expected = { maskedCard: 'NUARK-•••92P', wallet: 'family' }
  for (const method of ['qr', 'barcode', 'id', 'mobile'] as const) {
    const value = method === 'mobile' ? member.verifiedMobile : member.card
    expect(resolveMember(rows, { method, value })?.view).toEqual(expected)
  }
  expect(resolveMember(rows, { ...lookup, value: primary.card })?.view).toEqual({
    maskedCard: 'NUARK-•••456', wallet: 'primary',
  })
  expect(resolveMember(rows, lookup)).toEqual(resolveMember(rows, lookup))
})

test('OB-03B-02 · a card cannot substitute for unique, current individual and family evidence', () => {
  for (const change of [
    { status: 'pending' }, { status: 'suspended' }, { status: 'inactive' }, { verifiedMobile: undefined },
    { verifiedMobile: primary.verifiedMobile }, { familyRevision: 4 }, { revision: 0 }, { primaryCard: 'NUARK-XX0000' },
  ] as const) {
    expect(resolveMember([primary, { ...member, ...change }], lookup)).toBeUndefined()
  }
  for (const extra of [member, primary, { ...member, card: 'NUARK-ZZZZZZ' }]) {
    expect(resolveMember([primary, member, extra], lookup)).toBeUndefined()
  }
  expect(resolveMember([primary, member, member], { method: 'mobile', value: member.verifiedMobile })).toBeUndefined()
  expect(resolveMember([member, { ...primary, status: 'suspended' }], lookup)).toBeUndefined()
  expect(resolveMember([member, { ...primary, primaryCard: member.card }], lookup)).toBeUndefined()
  expect(resolveMember([member], lookup)).toBeUndefined()
  expect(resolveMember([primary], lookup)).toBeUndefined()
})

test('OB-03B-02 · allow exact ASCII IDs of six to eight letters or digits only', () => {
  expect(cardId('nuarka7k92p')).toBe(member.card)
  expect(cardId('NUARK-1234567')).toBe('NUARK-1234567')
  expect(cardId(primary.card)).toBe(primary.card)
  for (const value of ['A7K92P', 'NUARK-12345', 'NUARK-123456789', 'NUARK-A7K92*', 'NUARK-A7K92Ｐ', 'NUARK-A7K92P +1']) {
    expect(cardId(value)).toBeUndefined()
  }
})
