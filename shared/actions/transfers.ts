import { register, route, type Access } from '../../modules/operations/index'
import { mentionsTransfer, transferOperation } from '../transferPrompt'
import { batchAction, type BatchAction } from '../batchAction'
import { productReceivingPrompt, purchasePrompt } from '../purchasePrompt'
import { expiredTransferExamples, mentionsExpiredTransfer, stockPermission, stockPrompt } from '../stockPrompt'
import { definePack } from './contract'

const movement: Record<BatchAction['action'], Access> = {
  dispatch: 'dispatch', receive: 'receive', request: 'receive', output: 'production', waste: 'shared',
}

const stock = register('stock', stockPrompt, intent =>
  route('batch', intent.action === 'pending' ? 'read' : 'review', stockPermission(intent)))

export const transfers = definePack({
  owner: 'transfers', workspace: 'Transfers',
  priority: [
    { resolve: transferOperation },
    { claim: mentionsExpiredTransfer, resolve: stock },
  ],
  routes: [
    register('receiving', productReceivingPrompt, () => route('batch', 'read', 'receive')),
    register('purchase', purchasePrompt, () => route('batch', 'review', 'receive')),
    register('transfer', batchAction, ({ action }) => route('batch', 'review', movement[action])),
    stock,
  ],
  localOnly: [
    mentionsTransfer,
    text => /\breport\b.*\bwaste\b/i.test(text),
    text => /\breceive\b.*\b(?:purchase|(?:resale )?products?|barcode|of item)\b/i.test(text),
  ],
  local: [
    ['transfer.output', 'batch', 'production', 'review', 'Record 8 units completed for batch 1', 'Production'],
    ['receiving.open', 'batch', 'receive', 'read', 'Receive products'],
    ['purchase', 'batch', 'receive', 'review', 'Receive resale product'],
    ['purchase', 'batch', 'receive', 'review', 'Receive 6 of item Lime Soda'],
    ['purchase', 'batch', 'receive', 'review', 'Receive 6 of barcode 00123456'],
    ['transfer.dispatch', 'batch', 'dispatch', 'review', 'Dispatch 7 units from batch 1'],
    ['transfer.receive', 'batch', 'receive', 'review', 'Receive 7 units from batch 1'],
    ['transfer.request', 'batch', 'receive', 'review', 'Request 2 units from bakery batch 1'],
    ['shipment.history', 'batch', 'shared', 'read', 'Show dispatches for batch 1'],
    ['shipment.send', 'batch', 'dispatch', 'review', 'Dispatch pieces 1, 2, 3 from batch 1'],
    ['shipment.labels', 'batch', 'shared', 'manual', 'Print piece labels for dispatch 1 of batch 1'],
    ['shipment.receive', 'batch', 'receive', 'review', 'Receive pieces 1, 3 from dispatch 1 of batch 1'],
    ['shipment.receive', 'batch', 'receive', 'review', 'Receive 2 units from dispatch 2 of batch 1'],
    ['shipment.expired', 'batch', 'receive', 'review', 'Receive expired piece 2 from dispatch 1 of batch 1'],
    ['shipment.expired', 'batch', 'dispatch', 'review', 'Return expired piece 2 from dispatch 1 of batch 1'],
    ['stock.expiredTransfer', 'batch', 'receive', 'review', expiredTransferExamples.outlet],
    ['stock.expiredTransfer', 'batch', 'dispatch', 'review', expiredTransferExamples.bakery],
    ['stock.cancel', 'batch', 'receive', 'review', 'Cancel remaining request #1 for batch 1'],
    ['stock.report', 'batch', 'dispatch', 'review', 'Report 1 unit as bakery waste from batch 1', 'Waste'],
    ['stock.report', 'batch', 'receive', 'review', 'Report 1 unit as outlet waste from batch 1', 'Waste'],
    ['stock.pending', 'batch', 'shared', 'read', 'Show pending waste', 'Waste'],
    ['stock.approve', 'batch', 'reviewStock', 'review', 'Approve waste report #1 for batch 1', 'Waste'],
    ['stock.reject', 'batch', 'reviewStock', 'review', 'Reject waste report #1 for batch 1', 'Waste'],
    ['transfer.waste', 'batch', 'shared', 'review', 'Report 1 unit as waste from batch 1', 'Waste'],
    ['stock.report', 'batch', 'receive', 'review', 'Report 1 unit as outlet waste from batch 1 because Torn packet', 'Waste'],
    ['purchase', 'batch', 'receive', 'review', 'Receive 6 of item Lime Soda, lot LS-72, mfg 2026-12-01, exp 2027-03-01'],
  ],
})
