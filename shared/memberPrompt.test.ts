import { expect, test } from 'vitest'
import { mentionsMember, privateMemberInput } from './memberPrompt'
import { localOnly, localOperation } from './operations'

test.each(['Nu’Ark Café 2.0', "Nu'Ark Croissant", 'NuArk Coffee', 'NuArk Butter Cookies'])(
  'OB-03B-03 · preserve the product word boundary in a forecast for %s', product => {
    const prompt = 'Show production advice for ' + product
    expect(mentionsMember(prompt)).toBe(false)
    expect(privateMemberInput(prompt)).toBe(false)
    expect(localOperation(prompt)).toEqual({ id: 'productionAdvice', access: 'production', task: 'batch', policy: 'read' })
  },
)

test.each([
  'NUARK-A7K92P', 'nuarkabcdef', 'N U A R K - A 7 K 9 2 P', 'NUARK Ａ７Ｋ９２Ｐ', 'NUARK A B C D E F',
  'Nu’Ark—A7K92P', 'NUARK-AB', 'nuark a7k92p', 'NUARK-ABCDEF', 'NUARK:A7K92P', 'NUARK\u200bA7K92P',
])('OB-03B-03 · keep card input private even inside a product request · %s', card => {
  const prompt = 'Show production advice for ' + card
  expect(privateMemberInput(prompt)).toBe(true)
  expect(localOperation(prompt)).toBeUndefined()
  expect(localOnly(prompt)).toBe(true)
})
