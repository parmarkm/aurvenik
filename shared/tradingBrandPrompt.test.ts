import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOnly, localOperation } from './operations'
import { promptLibrary } from './promptExamples'
import { staffRoles } from './staff'
import { tradingBrandPrompt } from './tradingBrandPrompt'

const link = 'Link the current trading brand to my company'
const show = 'Show which company runs this café'

test.each([
  [link, 'link', 'company.linkBrand', 'review'],
  [show, 'show', 'company.showBrand', 'read'],
])('the General settings operation stays local and Owner-only for %s', (text, intent, id, policy) => {
  expect(tradingBrandPrompt(text)).toBe(intent)
  expect(localOperation(text)).toEqual({ task: 'general', access: 'admin', policy, id })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'general' })
  expect(checkRoute('/order', text, 'admin')).toEqual({ invalid: true })
  for (const role of staffRoles) {
    const visible = promptLibrary(role, 0).flatMap(group => group.rows).some(row => row.text === text)
    expect(visible).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test('ordinary spelling variants still distinguish the read from the review', () => {
  expect(tradingBrandPrompt('Which company runs this cafe?')).toBe('show')
  expect(tradingBrandPrompt('Please link current trading brand to the company.')).toBe('link')
})

test.each([
  link + ' and save', link + ' or change the name', show + '\n' + link, 'Link my brand to Example Foods',
  'Link trading brand Example Foods', 'Link the current trading brand to company 2', 'Show the trading brand for A or B',
])('ambiguous, named or mixed brand prompts stay out of inference and review (%s)', text => {
  expect(tradingBrandPrompt(text)).toBeUndefined()
  expect(localOnly(text)).toBe(true)
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})
