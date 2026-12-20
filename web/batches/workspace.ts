import { hasStaffPermission, type StaffRole, type StaffScope } from '../../shared/staff'

export function batchWorkspace(role?: StaffRole, scope?: StaffScope) {
  if (role && hasStaffPermission(role, 'receive') && !hasStaffPermission(role, 'production')) {
    if (scope && !scope.productReceipt) {
      return { outlet: true, title: 'Product stock', description: 'Bakery availability, requests and waste' }
    }
    return { outlet: true, title: 'Receive products', description: 'Bakery deliveries, resale products, requests and waste' }
  }
  return { outlet: false, title: 'Batches', description: 'Production, transfers, requests and waste' }
}
