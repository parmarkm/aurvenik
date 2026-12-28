import { activeStaffLimit, type Directory } from '../../shared/directory'
import { hasStaffPermission, mainStaffRoles, staffRoles, type StaffPermission, type StaffRole } from '../../shared/staff'
import type { staffPrompt } from '../../shared/staffPrompt'

export { staffRoleLabels as roles } from '../../shared/staff'

const duties = {
  production: 'Manage recipes and production. Enter materials, bills, issues and counts in Inventory management.',
  dispatch: 'Dispatch stock and report bakery waste.',
  receive: 'Receive finished products only. Request bakery stock and report outlet waste.',
  counter: 'Take orders, view sales, record approved refunds and close the day.',
  reviewStock: 'Review waste and stock reports and record supplier returns.',
} satisfies Record<Exclude<StaffPermission, 'admin' | 'label'>, string>

export function responsibilities(role: StaffRole) {
  if (hasStaffPermission(role, 'admin')) {
    return 'Full access, including accounts, settings, the activity log, supplier payments and credits.'
  }
  const roleDuties = (Object.keys(duties) as (keyof typeof duties)[])
    .filter(permission => hasStaffPermission(role, permission))
    .map(permission => duties[permission])
  if (role === 'executive-chef') roleDuties.push('Approve the return of a pre-order advance.')
  return roleDuties.join(' ')
}

export function visibleRoles(accounts: Person[]) {
  return staffRoles.filter(role => mainStaffRoles.some(item => item === role) || accounts.some(item => item.role === role))
}

export type Team = Directory & { managedExternally: boolean }
export type Person = Directory['accounts'][number]
export type Intent = Exclude<ReturnType<typeof staffPrompt>, undefined | { action: 'open' }>
export type Edit = {
  action: Intent['action']; before?: Person; target: Person; own: boolean
  revision: number; existing: Person[]
}
export type Access = { team: Team; username?: string; hasOrder: boolean }
export const orderWarning = 'Finish or hold your current order before resetting your password.'
export const limitWarning = 'All three accounts are in use. Deactivate an account to free a place.'
export const externalWarning = 'The server manages these accounts. Contact your administrator to change access.'

export function atLimit(team: Team) {
  return team.accounts.filter(person => person.active).length >= activeStaffLimit
}

export function resolveEdit({ team, username, hasOrder }: Access, request: Intent): Edit | string {
  const before = team.accounts.find(person => person.username === request.username)
  const own = !!before && before.username === username
  const { action } = request
  if (team.managedExternally) return externalWarning
  if (own && hasOrder) return orderWarning
  if (own && action !== 'reset') return 'You can only reset your own password here.'
  if (action === 'create' && before) return 'That username already exists. Choose another username.'
  if (action !== 'create' && !before) return 'No matching account. Check the username or refresh staff.'
  if (action === 'enable' && before?.active) return 'This account is already active.'
  if (action === 'disable' && !before?.active) return 'This account is already inactive.'
  if ((action === 'enable' || action === 'create') && atLimit(team)) return limitWarning
  const target = {
    username: request.username,
    active: action === 'enable' || (action !== 'disable' && (before?.active ?? true)),
    role: 'role' in request ? request.role : before!.role,
  }
  return { action, target, before, own, revision: team.revision, existing: team.accounts }
}
