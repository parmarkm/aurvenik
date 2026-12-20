import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import type { StaffRole } from '../staff'
import {
  eligibleDuties, employeeScope, validateChange, workforceInputSchema, type Duty, type Mapping,
  type Employee, type Workforce, type WorkforceInput,
} from './index'

const companyId = randomUUID()
const site = { companyId, location: 'Sample', stateCode: '27', createdAt: '2026-12-20' }
const mapping = { bakeryId: randomUUID(), outletId: randomUUID() }
const { bakeryId, outletId } = mapping
const person: Employee = { code: 'E01', name: 'Asha Rao', username: 'chef', job: 'Head chef', active: true, duties: ['bakeryReview'] }
const book: Workforce = {
  company: { id: companyId, legalName: 'Practice', companyType: 'private-limited', createdAt: site.createdAt },
  sites: [
    { ...site, id: bakeryId, activities: ['bakery'], code: 'BAK' },
    { ...site, id: outletId, activities: ['cafe', 'retail'], code: 'CAF' },
  ],
  directory: { revision: 5, accounts: [
    { username: 'chef', role: 'executive-chef', active: true }, { username: 'owner', role: 'admin', active: true },
    { username: 'sam', role: 'cashier', active: true }, { username: 'off', role: 'chef', active: false },
  ] },
  employees: [], mapping, revision: 1, history: [],
}
const command: WorkforceInput = {
  id: randomUUID(), companyId, revision: 1, directoryRevision: 5, change: { kind: 'employee', employee: person },
}

test.each<[StaffRole, Duty[]]>([
  ['admin', ['materialReceipt', 'dispatch', 'productReceipt', 'bakeryReview', 'outletReview']],
  ['executive-chef', ['materialReceipt', 'dispatch', 'bakeryReview', 'outletReview']],
  ['chef', ['materialReceipt', 'dispatch']], ['cafe', ['productReceipt']], ['cashier', ['productReceipt']],
  ['receiving-helper', ['productReceipt']], ['dispatch-helper', ['dispatch']],
])('EMP-001 %s has a bounded duty set and no financial or payroll grant', (role, expected) => {
  expect(eligibleDuties(role)).toEqual(expected)
})

test('EMP-001 authority follows the authenticated role and the mapped position', () => {
  const scoped = { ...book, employees: [person] }
  const user = { username: 'chef', role: 'executive-chef' as const }
  const empty = { blocked: false, review: [], dispatch: false, materialReceipt: false, productReceipt: false }
  expect(employeeScope(book, user)).toBeUndefined()
  expect(employeeScope(scoped, user)).toEqual({ ...empty, review: ['bakery'] })
  expect(employeeScope(scoped, { ...user, role: 'chef' })).toEqual(empty)
  expect(employeeScope({ ...scoped, mapping: null }, user)).toEqual(empty)
  expect(employeeScope({ ...book, employees: [{ ...person, active: false }] }, user)).toEqual({ ...empty, blocked: true })
})

test('EMP-001 link, retire after login disabled and restore with no grants', () => {
  const draft = { ...person, duties: [], username: '' }
  validateChange(book, { ...command, change: { kind: 'employee', employee: draft } })
  validateChange({ ...book, employees: [draft] }, command)
  const old = { ...person, username: 'off', duties: [] }
  const retired = { ...old, active: false }
  validateChange({ ...book, employees: [old] }, { ...command, change: { kind: 'employee', employee: retired } })
  validateChange({ ...book, employees: [retired] }, { ...command, change: { kind: 'employee', employee: old } })
})

test.each<Partial<Employee>>([
  { username: 'owner' }, { username: 'unknown' }, { username: 'sam' }, { username: 'off' },
  { username: '' }, { active: false }, { code: '-01' }, { duties: ['bakeryReview', 'bakeryReview'] },
  { duties: ['productReceipt'] }, { name: 'A\nB' }, { name: '  ' }, { job: '' },
])('EMP-001 rejects incompatible employee data %#', patch => {
  const change = { kind: 'employee' as const, employee: { ...person, ...patch } }
  expect(() => validateChange(book, { ...command, change })).toThrow()
})

test('EMP-001 other staff data, duplicate and reassigned links and stale approvals cannot pass', () => {
  const scoped = { ...book, employees: [person] }
  const check = (employee: Employee) => validateChange(scoped, { ...command, change: { kind: 'employee', employee } })
  expect(() => check({ ...person, code: 'E02' })).toThrow(/already linked/)
  expect(() => check({ ...person, username: '', duties: [] })).toThrow(/existing login/)
  expect(() => check({ ...person, active: false, duties: [] })).toThrow(/Disable/)
  expect(() => check(person)).toThrow(/already up to date/)
  expect(() => validateChange({ ...book, mapping: null }, command)).toThrow(/site/)
  for (const stale of [{ revision: 0 }, { directoryRevision: 0 }, { companyId: randomUUID() }]) {
    expect(() => validateChange(book, { ...command, ...stale })).toThrow(/Reload/)
  }
  expect(workforceInputSchema.safeParse({ ...command, actor: 'owner' }).success).toBe(false)
})

test('EMP-001 positions require compatible sites and stay bound across reviews', () => {
  const check = (work: Workforce, ids: Mapping) =>
    validateChange(work, { ...command, change: { kind: 'mapping', mapping: ids } })
  const empty = { ...book, mapping: null }
  expect(() => check(empty, { bakeryId: outletId, outletId: bakeryId })).toThrow(/bakery/)
  expect(() => check(empty, { bakeryId, outletId: randomUUID() })).toThrow(/outlet/)
  expect(() => check(empty, { bakeryId: '', outletId: '' })).toThrow()
  expect(() => check(book, { bakeryId, outletId: '' })).toThrow(/reassigned/)
  check(empty, { bakeryId, outletId: '' })
  check({ ...book, mapping: { bakeryId, outletId: '' } }, mapping)
  const shared: Workforce = { ...empty, sites: [{ ...book.sites[0], activities: ['cafe', 'bakery'] }] }
  check(shared, { bakeryId, outletId: bakeryId })
})
