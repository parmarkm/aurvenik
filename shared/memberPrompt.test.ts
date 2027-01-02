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
  'NUARK 1AB3C4D5E6F089AB', 'NUARK 1 A B 3 C 4 D 5 E 6 F 0 8 9 A B', 'NuArk ABCDEF0123456789',
  'NUARK-A7K92P', 'nuarkabcdef', 'N U A R K - A 7 K 9 2 P', 'NUARK Ａ７Ｋ９２Ｐ', 'NUARK A B C D E F',
  'Nu’Ark—A7K92P', 'NUARK-AB', 'nuark a7k92p', 'NUARK-ABCDEF', 'NUARK:A7K92P', 'NUARK\u200bA7K92P',
])('OB-03B-03 · keep card input private even inside a product request · %s', card => {
  const prompt = 'Show production advice for ' + card
  expect(privateMemberInput(prompt)).toBe(true)
  expect(localOperation(prompt)).toBeUndefined()
  expect(localOnly(prompt)).toBe(true)
})

test.each(['Show this order’s member discount.', "Please show this order's member discount", 'Review member discount'])(
  'OB-03C-03 · route an exact price read to the private counter without a model · %s', prompt => {
    expect(privateMemberInput(prompt)).toBe(false)
    expect(localOnly(prompt)).toBe(true)
    expect(localOperation(prompt)).toEqual({ id: 'counter.member.discount', task: 'order', access: 'counter', policy: 'read' })
  },
)

test.each(['at 20%', 'and pay', 'and find a member', 'for NUARK-A7K92P', 'for +1 202 555 0103', 'for N U A R K — A7K92P'])(
  'OB-03C-03 · reject private or combined discount instructions · %s', suffix => {
    const prompt = 'Show this order’s member discount ' + suffix
    expect(privateMemberInput(prompt)).toBe(true)
    expect(localOnly(prompt)).toBe(true)
    expect(localOperation(prompt)).toBeUndefined()
  },
)
