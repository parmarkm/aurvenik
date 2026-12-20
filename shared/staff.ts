import type { StaffSession as Login } from '../modules/staff/index'
export {
  mainStaffRoles, staffRoles, type StaffRole, type StaffIdentity,
  staffRoleLabels, staffPermissions, type StaffPermission,
  hasStaffPermission,
} from '../modules/staff/index'

export type StaffScope = {
  blocked: boolean
  recipeTrial?: boolean
  materialReceipt: boolean
  productReceipt: boolean
  dispatch: boolean
  review: ('bakery' | 'outlet')[]
}
export type StaffSession = Login & { scope?: StaffScope }
