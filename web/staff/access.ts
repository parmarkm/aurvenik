import { activeStaffLimit, type Directory } from '../../shared/directory'
import type { StaffRole } from '../../shared/staff'
import type { staffPrompt } from '../../shared/staffPrompt'

export const roles = {
  admin: 'Administrator', chef: 'Chef', cashier: 'Cashier',
  'dispatch-helper': 'Dispatch helper', 'receiving-helper': 'Receiving helper',
} satisfies Record<StaffRole, string>

export const responsibilities = {
  admin: 'Owner or executive chef. All operations, staff access, settings and waste approval.',
  chef: 'Recipes, materials, production, bakery dispatch and bakery waste reports.',
  cashier: 'Sales, outlet receiving, replenishment requests, outlet waste reports and night close.',
  'dispatch-helper': 'Bakery dispatch and bakery waste reports.',
  'receiving-helper': 'Outlet receiving, replenishment requests and outlet waste reports.',
} satisfies Record<StaffRole, string>

export type Team = Directory & { managedExternally: boolean }
export type Person = Directory['accounts'][number]
export type Intent = Exclude<ReturnType<typeof staffPrompt>, undefined | { action: 'open' }>
export type Edit = {
  action: Intent['action']; before?: Person; target: Person; first: boolean; own: boolean
  revision: number; existing: Person[]
}
export type Access = { team: Team; username?: string; hasOrder: boolean }
export const orderWarning = 'Finish or hold your current order before changing sign-in.'
export const limitWarning = 'All three accounts are in use. Deactivate an account to free a place.'
export const externalWarning = 'The server manages these accounts. Contact your administrator to change access.'

export function atLimit(team: Team) {
  return team.accounts.filter(person => person.active).length >= activeStaffLimit
}

export function resolveEdit({ team, username, hasOrder }: Access, request: Intent): Edit | string {
  const before = team.accounts.find(person => person.username === request.username)
  const first = !team.accounts.length
  const own = !!before && before.username === username
  const { action } = request
  if (team.managedExternally) return externalWarning
  if (first && (action !== 'create' || request.role !== 'admin')) return 'Set up an administrator first.'
  if ((first || own) && hasOrder) return orderWarning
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
  return { action, target, before, first, own, revision: team.revision, existing: team.accounts }
}
