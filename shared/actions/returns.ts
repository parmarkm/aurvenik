import { register, route } from '../../modules/operations/index'
import { mentionsReturn, returnPrompt } from '../returns/prompt'
import { definePack } from './contract'

const resolve = register('saleReturns', returnPrompt, ({ action }) => {
  if (action === 'approve') return route('sales', 'review', 'admin')
  return route('sales', action === 'record' ? 'review' : 'read')
})

export const saleReturns = definePack({
  owner: 'saleReturns', workspace: 'Counter',
  priority: [{ claim: mentionsReturn, resolve }],
  routes: [],
  localOnly: [],
  local: [
    ['saleReturns.list', 'sales', 'counter', 'read', 'Show sale returns'],
    ['saleReturns.lookup', 'sales', 'counter', 'read', 'Show sale return for receipt 12'],
    ['saleReturns.approve', 'sales', 'admin', 'review', 'Review the reversal for receipt 12'],
    ['saleReturns.record', 'sales', 'counter', 'review', 'Record refund for receipt 12'],
  ],
})
