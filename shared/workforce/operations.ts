import { materialPrompt } from '../materialPrompt'
import { procurementPrompt } from '../procurementPrompt'
import type { StaffRole, StaffScope } from '../staff'
import type { Operation } from '../../modules/operations/index'

type StockDuty = 'materialReceipt' | 'productReceipt' | 'dispatch'

function intake(id: string, text: string) {
  if (id.startsWith('supply.')) return true
  if (id === 'materials.bills') {
    const draft = materialPrompt(text)
    return draft?.action === 'bills' && draft.target.action === 'new'
  }
  if (id === 'procurement.document') {
    const draft = procurementPrompt(text)
    return draft?.action === 'document' && draft.kind === 'invoice'
  }
  return ['materials.receive', 'receipt', 'procurement.receive'].includes(id)
}

function operationDuty({ id, access }: Operation, text: string): StockDuty | undefined {
  if (intake(id, text)) return 'materialReceipt'
  if (['transfer.dispatch', 'shipment.send'].includes(id)) return 'dispatch'
  if (['transfer.receive', 'shipment.receive', 'receiving.open', 'purchase'].includes(id)) return 'productReceipt'
  if (id === 'shipment.expired' || id === 'stock.expiredTransfer') return access === 'dispatch' ? 'dispatch' : 'productReceipt'
}

// This further narrows a role-authorized request. The stored report determines
// its location at review time. A suggestion cannot choose a location for it.
export function assignedPrompt(role: StaffRole | undefined, scope: StaffScope | undefined, operation: Operation, text: string) {
  if (!role || scope?.blocked) return false
  if (operation.id.startsWith('trials.')) {
    const materials = operation.id === 'trials.linkTrialIssue' && operation.policy === 'read'
    return role === 'admin' || !scope || (scope.recipeTrial === true && (!materials || scope.materialReceipt))
  }
  if (operation.id === 'closing.shortage' || operation.id === 'closing.report') {
    return role === 'admin' || (role === 'executive-chef' && !!scope?.review.length)
  }
  const duty = operationDuty(operation, text)
  return !duty || !scope || scope[duty]
}
