export const staffRoles = ['admin', 'chef', 'cashier', 'dispatch-helper', 'receiving-helper'] as const
export type StaffRole = typeof staffRoles[number]
export type StaffIdentity = { username: string; role: StaffRole }
export type StaffSession = { required: boolean; user?: StaffIdentity }

export const staffPermissions = {
  label: staffRoles,
  production: ['admin', 'chef'],
  dispatch: ['admin', 'chef', 'dispatch-helper'],
  receive: ['admin', 'cashier', 'receiving-helper'],
  counter: ['admin', 'cashier'],
  admin: ['admin'],
} as const satisfies Record<string, readonly StaffRole[]>

export type StaffPermission = keyof typeof staffPermissions
export function hasStaffPermission(role: StaffRole, permission: StaffPermission) {
  const roles: readonly StaffRole[] = staffPermissions[permission]
  return roles.includes(role)
}
