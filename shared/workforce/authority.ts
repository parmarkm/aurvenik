import type { Site } from '../site'
import { hasStaffPermission, type StaffIdentity, type StaffRole, type StaffScope } from '../staff'
import { duties, type Duty, type Mapping, type Position, type Workforce } from './types'

export const dutyLabels: Record<Duty, string> = {
  materialReceipt: 'Receive materials',
  dispatch: 'Dispatch products',
  productReceipt: 'Receive products',
  bakeryReview: 'Review bakery shortages',
  outletReview: 'Review outlet shortages',
}

export function supportsPosition(site: Site, position: Position) {
  if (position === 'bakery') return site.activities.includes('bakery')
  return site.activities.some(activity => activity === 'cafe' || activity === 'retail' || activity === 'wholesale')
}

export function locationOf(duty: Duty): Position {
  return duty === 'productReceipt' || duty === 'outletReview' ? 'outlet' : 'bakery'
}

export function dutySite(mapping: Mapping | null, duty: Duty) {
  return locationOf(duty) === 'outlet' ? mapping?.outletId : mapping?.bakeryId
}

export function eligibleDuties(role: StaffRole): Duty[] {
  return duties.filter(duty => {
    if (duty === 'materialReceipt') return hasStaffPermission(role, 'production')
    if (duty === 'dispatch') return hasStaffPermission(role, 'dispatch')
    if (duty === 'productReceipt') return hasStaffPermission(role, 'receive')
    return hasStaffPermission(role, 'reviewStock')
  })
}

// Undefined means existing role permissions. A linked person with no duties
// has an explicit empty scope and cannot fall back to those legacy defaults.
export function employeeScope(book: Pick<Workforce, 'employees' | 'mapping'>, user: StaffIdentity): StaffScope | undefined {
  if (user.role === 'admin') return
  const person = book.employees.find(row => row.username && row.username === user.username)
  if (!person) return
  const allowed = eligibleDuties(user.role)
  const has = (duty: Duty) => person.active && allowed.includes(duty) &&
    person.duties.includes(duty) && !!dutySite(book.mapping, duty)
  const review: Position[] = []
  if (has('bakeryReview')) review.push('bakery')
  if (has('outletReview')) review.push('outlet')
  return {
    ...(person.recipeTrial && person.active && book.mapping?.bakeryId && hasStaffPermission(user.role, 'production') && { recipeTrial: true }),
    blocked: !person.active, review, dispatch: has('dispatch'),
    productReceipt: has('productReceipt'), materialReceipt: has('materialReceipt'),
  }
}
