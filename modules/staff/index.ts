export const mainStaffRoles = ['admin', 'executive-chef', 'chef', 'cafe', 'cashier'] as const
export const staffRoles = [...mainStaffRoles, 'dispatch-helper', 'receiving-helper'] as const
export type StaffRole = typeof staffRoles[number]
export type StaffIdentity = { username: string; role: StaffRole }
export type StaffSession = {
  required: boolean
  user?: StaffIdentity
  setupRequired?: boolean
  setupLocalOnly?: boolean
  context?: string
}

export const staffRoleLabels = {
  admin: 'Owner',
  'executive-chef': 'Executive Chef',
  chef: 'Bakery',
  cafe: 'Café',
  cashier: 'Barista',
  'dispatch-helper': 'Dispatch helper',
  'receiving-helper': 'Receiving helper',
} satisfies Record<StaffRole, string>

const production = ['admin', 'executive-chef', 'chef'] as const
const counter = ['admin', 'cafe', 'cashier'] as const

export const staffPermissions = {
  label: staffRoles,
  production,
  dispatch: [...production, 'dispatch-helper'],
  receive: [...counter, 'receiving-helper'],
  counter,
  reviewStock: ['admin', 'executive-chef'],
  admin: ['admin'],
} as const satisfies Record<string, readonly StaffRole[]>

export type StaffPermission = keyof typeof staffPermissions
export function hasStaffPermission(role: StaffRole, permission: StaffPermission) {
  const roles: readonly StaffRole[] = staffPermissions[permission]
  return roles.includes(role)
}
