import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOnly, localOperation } from './operations'
import { promptLibrary } from './promptExamples'
import { sitePrompt, type SiteDraft } from './sitePrompt'
import { staffRoles } from './staff'

const bakery = 'Add site BAK at Basement in Maharashtra for bakery production'
const cafe = 'Add site CAF at Ground floor in Maharashtra for café service and retail'

test('two operating areas use the same draft fields and remain distinct', () => {
  expect(sitePrompt(bakery)).toEqual({ code: 'BAK', location: 'Basement', stateCode: '27', activities: ['bakery'] })
  expect(sitePrompt(cafe)).toEqual({ code: 'CAF', location: 'Ground floor', stateCode: '27', activities: ['cafe', 'retail'] })
  const both = 'Please add site b-1 at 3 Main Road in Jammu and Kashmir for retail, cafe service, bakery production and wholesale.'
  expect(sitePrompt(both)).toEqual({
    code: 'B-1', location: '3 Main Road', stateCode: '01', activities: ['bakery', 'cafe', 'retail', 'wholesale'],
  })
})

test.each([bakery, cafe])('owner-only review without inference for %s', text => {
  expect(localOperation(text)).toEqual({ task: 'general', access: 'admin', policy: 'review', id: 'company.addSite' })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'general' })
  expect(checkRoute('/order', text, 'admin')).toEqual({ invalid: true })
  for (const role of staffRoles) {
    const visible = promptLibrary(role, 0).flatMap(group => group.rows).some(row => row.text === text)
    expect(visible).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', text, role)).toThrow(/account/)
  }
})

test.each<[string, SiteDraft]>([
  ['Add site', { code: '', location: '', stateCode: '', activities: [] }],
  ['Add site at 3 Main Road in 27', { code: '', location: '3 Main Road', stateCode: '27', activities: [] }],
  ['Add site AB or CD at Basement or Shop in West for retail or wholesale', { code: '', location: '', stateCode: '', activities: [] }],
  ['Add site BAK at Basement in Unknown for retail and delivery', { code: 'BAK', location: 'Basement', stateCode: '', activities: [] }],
  ['Add site BAK at in Maharashtra for wholesale', { code: 'BAK', location: '', stateCode: '27', activities: ['wholesale'] }],
  ['Add site BAK at House at Shop in Delhi in Goa for retail', { code: 'BAK', location: '', stateCode: '', activities: ['retail'] }],
])('missing or ambiguous fields require clarification (%s)', (text, expected) => {
  expect(sitePrompt(text)).toEqual(expected)
})

test.each([
  bakery + ' and save', cafe + ' and register GST', bakery + '\n' + cafe, 'Add site BAK with password 123',
  'Move site BAK to 2 Main Road', 'Show the address of this site', 'Link sites X and Y',
])('unsupported site requests stay local without an operation (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(sitePrompt(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})
