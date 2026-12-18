import { hasStaffPermission, type StaffRole } from '../../shared/staff'

export function batchWorkspace(role?: StaffRole) {
  if (role && hasStaffPermission(role, 'receive') && !hasStaffPermission(role, 'production')) {
    return { outlet: true, title: 'Receive products', description: 'Bakery deliveries, resale products, requests and waste' }
  }
  return { outlet: false, title: 'Batches', description: 'Production, transfers, requests and waste' }
}
