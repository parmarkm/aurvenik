import { refundAccess } from './advanceRefunds'
// Public entry point used by the API, editor adapters and local assistant.
export { localOnly, localOperation } from './actions/index'
import { allows, permits as basePermission, type Operation } from '../modules/operations/index'
import type { StaffRole } from './staff'

export function permits(role: StaffRole | undefined, operation: Operation) {
  if (operation.task === 'sales') {
    if (operation.id === 'refunds.list') return refundAccess(role, 'list')
    if (operation.id === 'refunds.approve') return refundAccess(role, 'approve')
    if (operation.id === 'refunds.record') return refundAccess(role, 'record')
  }
  // A shortage reviewer can reach this one panel without opening cash reports.
  if (operation.task === 'closing' && operation.access === 'reviewStock') {
    return (operation.id === 'closing.report' || operation.id === 'closing.shortage') && allows(role, operation.access)
  }
  return basePermission(role, operation)
}
