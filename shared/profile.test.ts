import { describe, expect, test } from 'vitest'
import { profileInputSchema } from './profile'

const id = 'af35aa10-69c2-487b-b9d3-e162bcfe1f20'
const input = { id, companyId: id, recordId: id, section: 'details', revision: 0 }

describe('corporate profile', () => {
  test('accepts partial details and normalises identifiers', () => {
    const values = { cin: 'u12345mh2020ptc123456 ', tan: 'MUMX12345F', pan: 'abcde1234f', yearStart: '04' }
    expect(profileInputSchema.parse({ ...input, values }).values).toEqual({
      ...values, cin: 'U12345MH2020PTC123456', pan: 'ABCDE1234F',
    })
  })
  test.each([
    { cin: '123' }, { pan: '123' }, { tan: '123' }, { incorporationDate: '2026-02-29' },
    { yearStart: '13' }, { legalName: 'Replacement' }, { nature: 'a\nb' }, { abbreviation: 'x'.repeat(33) },
  ])('rejects invalid corporate changes %j', values => {
    expect(profileInputSchema.safeParse({ ...input, values }).success).toBe(false)
  })
})
