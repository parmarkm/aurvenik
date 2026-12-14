import { hasStaffPermission, type StaffPermission, type StaffRole } from './staff'
import type { SalesAnswer } from './productSales'

export type AssistantTask = 'order' | 'menu' | 'hold' | 'recipe' | 'batch' | 'branding' | 'closing' | 'materials' | 'staff' | 'dashboard' | 'inventory'
export type AssistantAnswer = SalesAnswer | { task: AssistantTask }

const permissions: Record<AssistantTask, StaffPermission | 'shared'> = {
  order: 'counter', menu: 'admin', hold: 'counter', recipe: 'production', batch: 'shared',
  branding: 'admin', closing: 'counter', materials: 'production', staff: 'admin', dashboard: 'shared', inventory: 'production',
}

export function allowsTask(role: StaffRole | undefined, task: AssistantTask) {
  const permission = permissions[task]
  return !role || permission === 'shared' || hasStaffPermission(role, permission)
}
