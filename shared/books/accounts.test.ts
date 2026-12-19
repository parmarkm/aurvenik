import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { bookInputSchema, validateChange, type BookEntry } from './index'
import { bookPrompt } from './prompt'

const id = randomUUID()
const change = { kind: 'account', code: '1100', name: 'Bank', category: 'asset' } as const
const row: BookEntry = { id, companyId: randomUUID(), revision: 1, change, actor: 'owner', at: '2026-04-01T12:00:00Z' }

test('chart codes and names stay unique after normalisation', () => {
  const command = { id, revision: 1, companyId: row.companyId }
  expect(bookInputSchema.parse({ ...command, change: { ...change, code: 'b-1' } }).change).toMatchObject({ code: 'B-1' })
  expect(validateChange([], { ...change, name: 'Director OTP 123456' })).toMatch(/credentials/)
  expect(validateChange([], { ...change, name: 'UPI clearing' })).toBeUndefined()
  expect(validateChange([row], { ...change, name: 'Cash' })).toMatch(/code/)
  expect(validateChange([row], { ...change, name: 'bANK', code: '1101' })).toMatch(/name/)
  for (const fields of [{ code: ' ' }, { name: 'a\nb' }, { category: 'tax' }, { amount: 1 }]) {
    expect(bookInputSchema.safeParse({ ...command, change: { ...change, ...fields } }).success).toBe(false)
  }
})

test('book prompt offers the same editable values and refuses chained writes', () => {
  expect(bookPrompt('Add asset account 1100 Bank')?.fields).toEqual({ code: '1100', name: 'Bank', category: 'asset' })
  expect(bookPrompt('Add asset account 1100 Bank and confirm')).toBeUndefined()
  expect(bookPrompt('Please show the chart of accounts.')?.action).toBe('chart')
})
