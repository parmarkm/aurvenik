import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { Employee, Workforce } from '../../shared/workforce'
import { workforcePrompt } from '../../shared/workforcePrompt'
import { reviewInput, start } from './draft'
import { accountAccess } from './summary'

const companyId = randomUUID(), bakeryId = randomUUID(), outletId = randomUUID()
const createdAt = '2026-12-20T00:00:00Z'
const site = { companyId, createdAt, location: 'Test', stateCode: '27' }
const employee: Employee = {
  code: 'E01', username: 'chef', active: true, name: 'Asha Rao', job: 'Chef', duties: ['bakeryReview'],
}
const book: Workforce = {
  revision: 2, company: { id: companyId, legalName: 'Practice', companyType: 'private-limited', createdAt },
  mapping: { bakeryId, outletId }, history: [], employees: [employee],
  sites: [
    { ...site, id: bakeryId, code: 'BAK', activities: ['bakery'] },
    { ...site, id: outletId, code: 'CAF', activities: ['cafe'] },
  ],
  directory: { revision: 3, accounts: [{ username: 'chef', role: 'executive-chef', active: true }] },
}

test('EMP-003 an incomplete site mapping can be completed without rebinding a confirmed position', () => {
  const partial = { ...book, mapping: { bakeryId, outletId: '' } }
  expect(start(partial, { action: 'mapping', outletCode: 'CAF' })).toMatchObject({ change: { mapping: book.mapping } })
  expect(start(partial, { action: 'mapping', outletCode: 'BAK' })).toHaveProperty('error')
  expect(start(partial, { action: 'mapping', bakeryCode: 'CAF' })).toHaveProperty('error')
  expect(start(partial, { action: 'mapping', outletCode: '404' })).toHaveProperty('error')
  expect(partial.mapping).toEqual({ bakeryId, outletId: '' })
})

test('EMP-003 roster summary describes effective access after a role or account change', () => {
  expect(accountAccess(book, 'chef')).toContain('Review bakery shortages · BAK')
  expect(accountAccess(book, 'chef')).not.toContain('CAF')
  const directory: Workforce['directory'] = { revision: 4, accounts: [{ username: 'chef', role: 'chef', active: true }] }
  expect(accountAccess({ ...book, directory }, 'chef')).toContain('No site duties')
  directory.accounts[0].active = false
  expect(accountAccess({ ...book, directory }, 'chef')).toContain('Account inactive')
})

test('EMP-007 an assignment prompt replaces only the duties, retaining both revisions and the employee identity', () => {
  const request = workforcePrompt('Set duties for employee E01 to outlet review')
  if (!request) throw new Error('Missing employee assignment')
  const form = start(book, request)
  if (!('change' in form)) throw new Error('Missing draft')
  const updated = { ...employee, duties: ['outletReview'] }
  expect(reviewInput(book, form)).toMatchObject({
    revision: 2, directoryRevision: 3, change: { kind: 'employee', employee: updated },
  })
  expect(book.employees[0].duties).toEqual(['bakeryReview'])
})

test('P05-A a recipe trial toggle preserves other duties while a full assignment replaces them', () => {
  function proposal(prompt: string, prior: Employee) {
    const snapshot = { ...book, employees: [prior] }
    const intent = workforcePrompt(prompt)
    if (!intent) throw new Error('Expected a duty assignment')
    const form = start(snapshot, intent)
    if (!('change' in form)) throw new Error('Missing draft')
    return reviewInput(snapshot, form).change
  }
  const enabled = { ...employee, recipeTrial: true }
  expect(proposal('Enable recipe trials for employee e01', employee)).toEqual({ kind: 'employee', employee: enabled })
  expect(proposal('Disable recipe trials for employee E01', enabled)).toEqual({ kind: 'employee', employee })
  const assign = 'Set duties for employee E01 to '
  expect(proposal(assign + 'none', enabled)).toEqual({ kind: 'employee', employee: { ...employee, duties: [] } })
  expect(proposal(assign + 'recipe trials and bakery review', employee)).toEqual({ kind: 'employee', employee: enabled })
  expect(workforcePrompt(assign + 'recipe trials and recipe trials')).toBeUndefined()
  expect(employee).not.toHaveProperty('recipeTrial')
})

test('EMP-007 adding a duplicate code cannot silently edit an existing employee', () => {
  expect(start(book, { action: 'add', code: 'E01' })).toHaveProperty('error')
  const change = { kind: 'employee' as const, employee: { ...employee, code: 'e01', name: 'Another person' } }
  expect(() => reviewInput(book, { change })).toThrow(/already exists/)
  expect(start(book, { action: 'link', code: 'E01', username: 'another' })).toHaveProperty('error')
})
