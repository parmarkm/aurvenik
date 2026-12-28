import { register, route } from '../../modules/operations/index'
import { mentionsAdvanceRefund, refundPrompt } from '../advanceRefunds'
import { definePack } from './contract'

export const refunds = definePack({
  owner: 'refunds', workspace: 'Counter',
  routes: [register('refunds', refundPrompt, ({ action }) => route('sales', action === 'list' ? 'read' : 'review', 'shared'))],
  localOnly: [mentionsAdvanceRefund],
  local: [
    ['refunds.list', 'sales', 'shared', 'read', 'Show pre-order refunds'],
    ['refunds.approve', 'sales', 'shared', 'review', 'Approve advance refund for pre-order B12'],
    ['refunds.record', 'sales', 'shared', 'review', 'Record advance refund for pre-order B12'],
  ],
})
