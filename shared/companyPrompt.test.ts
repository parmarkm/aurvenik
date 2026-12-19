import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { companyPrompt } from './companyPrompt'
import { localOnly, localOperation } from './operations'
import { promptLibrary } from './promptExamples'
import { settingsPrompt } from './settingsPrompt'
import { staffRoles } from './staff'

const example = 'Set the legal company to Example Foods Private Limited, a private limited company.'

test('company.create opens a local Owner review without changing receipt settings', () => {
  expect(companyPrompt(example)).toEqual({ legalName: 'Example Foods Private Limited', companyType: 'private-limited' })
  expect(settingsPrompt(example)).toBeUndefined()
  expect(companyPrompt('Set business name to Nu’Ark')).toBeUndefined()
  expect(localOperation(example)).toEqual({ task: 'general', access: 'admin', policy: 'review', id: 'company.create' })
  expect(checkRoute('', example, 'admin')).toEqual({ destination: 'general' })
  for (const route of ['/batch', '/recipe', '/order', '/menu', '/hold']) {
    expect(checkRoute(route, example, 'admin')).toEqual({ invalid: true })
  }
})

test('company previews and examples are restricted to the Owner', () => {
  for (const role of staffRoles) {
    const visible = promptLibrary(role, 0).flatMap(group => group.rows).some(row => row.text === example)
    expect(visible).toBe(role === 'admin')
    if (role !== 'admin') expect(() => checkRoute('', example, role)).toThrow(/account/)
  }
})

test('the legal name is preserved and its suffix alone never supplies a company type', () => {
  const legalName = 'Nu’Ark & Co. Private Limited'
  expect(companyPrompt('Please set legal company name to  ' + legalName + '  ')).toEqual({ legalName, companyType: '' })
})

test.each([
  'Create legal company', 'Set legal company to', 'Set legal company to First or Second, a private limited company',
  'Set legal company to Example, a public company',
])('incomplete or ambiguous requests need clarification on screen (%s)', text => {
  expect(companyPrompt(text)).toEqual({ legalName: '', companyType: '' })
  expect(checkRoute('', text, 'admin')).toEqual({ destination: 'general' })
})

test.each([
  example + ' and save', example + '\nSet address to 123', example + ' and set an API key',
  'Change company name and print an invoice', 'Which legal entity owns this brand?', 'My company is Example Pvt. Ltd.',
])('unrecognized or mixed company requests stay out of inference and editors (%s)', text => {
  expect(localOnly(text)).toBe(true)
  expect(companyPrompt(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})
