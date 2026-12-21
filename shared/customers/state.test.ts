import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import {
  confirmCodeSchema, customerSchema, lookupSchema, nextCustomer, normalizePhone, proofSchema, requestCodeSchema,
  verifiedCustomer, type CustomerInput,
} from './index'

const id = randomUUID(), operationId = randomUUID(), company = randomUUID()
const at = '2026-12-21T09:30:00.000Z'
const profile = { phone: '90000 00001', name: 'Example', contact: false, campaign: false }
const input: CustomerInput = { id, revision: 0, operationId, consent: true, profile }
const first = nextCustomer(undefined, input, company, 'owner', at)
const edit = { ...input, operationId: randomUUID(), revision: 1 }
const proof = { id, operationId: randomUUID(), revision: 1, challengeId: randomUUID(), verifiedAt: at }

test('CUS-01 · exact local numbers, explicit international prefixes and affirmative lookup permission', () => {
  for (const phone of ['90000-00001', '+91 (90000) 00001', '+919000000001']) {
    expect(lookupSchema.parse({ phone, consent: true }).phone).toBe('+919000000001')
  }
  expect(normalizePhone('+1 202 555 0103')).toBe('+12025550103')
  for (const phone of ['12345', '9876543210 ext 5', '+012345678', '+91912345678', '++1 202 555 0103']) {
    expect(normalizePhone(phone)).toBeUndefined()
  }
  expect(lookupSchema.safeParse({ ...profile, consent: false }).success).toBe(false)
  expect(lookupSchema.safeParse({ phone: profile.phone, consent: false }).success).toBe(false)
})

test('CUS-02 · saving requires separate permission and forbids client assertion of verification', () => {
  for (const extra of [{ consent: false }, { verifiedAt: at }, { actor: 'owner' }, { companyId: company }]) {
    expect(customerSchema.safeParse({ ...input, ...extra }).success).toBe(false)
  }
  expect(nextCustomer(undefined, input, company, 'owner', at)).toEqual(first)
  expect(first).toMatchObject({ revision: 1, profile: { contact: false, campaign: false } })
  expect(first.verifiedAt).toBeUndefined()
})

test('CUS-03 · optional yearless calendar dates and company facts are independent of legal tax decisions', () => {
  const business = { name: 'Example Bakery', address: 'Practice lane', state: '27', pin: '400001', gstin: '27abcde1234f1z5' }
  const valid = { ...profile, birthday: '02-29', anniversary: '12-31', email: 'demo@example.test', business }
  expect(customerSchema.parse({ ...input, profile: valid }).profile.business?.gstin).toBe('27ABCDE1234F1Z5')
  for (const extra of [
    { birthday: '02-30' }, { anniversary: '2020-12-01' }, { email: 'bad' }, { name: 'A\nB' },
    { business: { ...business, state: '07' } }, { business: { ...business, pin: 'unknown' } },
    { business: { ...business, state: '00', gstin: undefined } },
  ]) expect(customerSchema.safeParse({ ...input, profile: { ...valid, ...extra } }).success).toBe(false)
})

test('CUS-04 · neither consent implies the other. Withdrawal preserves the prior decision', () => {
  for (const [contact, campaign] of [[true, false], [false, true], [true, true]]) {
    const result = nextCustomer(first, { ...edit, profile: { ...profile, contact, campaign } }, company, 'barista', at)
    expect(result.profile).toMatchObject({ contact, campaign })
    const withdrawal = nextCustomer(result, { ...edit, revision: 2, operationId: randomUUID() }, company, 'barista', at)
    expect(withdrawal.profile).toMatchObject({ contact: false, campaign: false })
    expect(result.profile).toMatchObject({ contact, campaign })
  }
})

test('CUS-05 · only proof can verify and a different phone clears verification and permissions', () => {
  expect(requestCodeSchema.safeParse({ id, revision: 1, operationId, consent: false }).success).toBe(false)
  expect(confirmCodeSchema.safeParse({ ...proof, code: '123456' }).success).toBe(false)
  expect(proofSchema.safeParse({ ...proof, code: '123456' }).success).toBe(false)
  const verified = verifiedCustomer(first, proof, 'owner', at)
  expect(verified.profile).toMatchObject({ contact: false, campaign: false })
  const both = { ...profile, contact: true, campaign: true }
  const enabled = nextCustomer(verified, { ...edit, revision: 2, profile: both }, company, 'owner', at)
  expect(enabled.verifiedAt).toBe(at)
  const update = { ...edit, revision: 3, operationId: randomUUID(), profile: { ...both, phone: '9000000002' } }
  const changed = nextCustomer(enabled, update, company, 'owner', at)
  expect(changed.verifiedAt).toBeUndefined()
  expect(changed.profile).toMatchObject({ contact: false, campaign: false })
  expect(() => verifiedCustomer(changed, proof, 'owner', at)).toThrow(/changed/)
})

test('CUS-09 · stale, foreign and misdirected changes stop before projection', () => {
  expect(() => nextCustomer(first, input, company, 'owner', at)).toThrow(/changed/)
  expect(() => nextCustomer(first, edit, randomUUID(), 'owner', at)).toThrow(/changed/)
  expect(() => nextCustomer(first, { ...edit, id: randomUUID() }, company, 'owner', at)).toThrow(/changed/)
  expect(() => nextCustomer(undefined, edit, company, 'owner', at)).toThrow(/changed/)
})
