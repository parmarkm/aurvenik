import { localOperation } from '../../shared/operations'
import { productReceivingPrompt, purchasePrompt } from '../../shared/purchasePrompt'
import type { Suggestion } from './model'
import type { PurchaseState } from './usePurchase'

type Receiving = {
  showProducts: () => void
  purchase: Pick<PurchaseState, 'open' | 'pending' | 'busy'>
  open?: (suggestion: Suggestion) => void
}

function materialGuidance(text: string, production: boolean) {
  const task = localOperation(text)?.task
  if (task !== 'materials' && task !== 'inventory') return
  return production ? 'Use Inventory management for materials and supplier bills.'
    : 'The outlet receives finished products only. Ask the bakery to record materials in Inventory management.'
}

export function lookupReceiving(text: string, props: Receiving, receive: boolean, warn: (message: string) => void) {
  const guidance = materialGuidance(text, !!props.open)
  if (guidance) {
    warn(guidance)
    return true
  }
  const list = productReceivingPrompt(text)
  const request = purchasePrompt(text)
  if (!request && !list) return false
  if (!receive) warn('Only outlet staff can receive products.')
  else if (list) props.showProducts()
  else if (props.purchase.pending || props.purchase.busy) warn('Finish the unconfirmed product receipt before receiving another lot.')
  else {
    const error = props.purchase.open(request)
    if (error) warn(error)
  }
  return true
}
