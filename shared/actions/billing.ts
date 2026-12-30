import { billReviewPrompt } from '../readinessPrompt'
import { register, route } from '../../modules/operations/index'
import { billingPrompt, mentionsBilling } from '../billingPrompt'
import { definePack } from './contract'

export const billing = definePack({
  owner: 'billing', workspace: 'Books',
  priority: [{ resolve: register('billing', billingPrompt, ({ action, pos }) => {
    const read = pos === 'status' || ['overview', 'preorders', 'reprint', 'receivables'].includes(action)
    return route('books', read ? 'read' : 'review')
  }) }],
  routes: [register('billing.readiness', billReviewPrompt, () => route('books', 'review'))],
  localOnly: [mentionsBilling, value => !!billingPrompt(value)],
  local: [
    ['billing.readiness', 'books', 'admin', 'review', 'Check whether I can issue this order.'],
    ['billing.overview', 'books', 'admin', 'read', 'Open billing'],
    ['billing.preorders', 'books', 'admin', 'read', 'Show open pre-orders'],
    ['billing.receivables', 'books', 'admin', 'read', 'Show customer receivables'],
    ['billing.setup', 'books', 'admin', 'review', 'Configure billing terms'],
    ['billing.setup', 'books', 'admin', 'review', 'Configure POS billing'],
    ['billing.setup', 'books', 'admin', 'read', 'Show POS billing status'],
    ['billing.setup', 'books', 'admin', 'review', 'Pause automatic billing'],
    ['billing.issue', 'books', 'admin', 'review', 'Prepare this wholesale invoice'],
    ['billing.issue', 'books', 'admin', 'review', 'Prepare a retail invoice for 2 Cappuccino'],
    ['billing.receipt', 'books', 'admin', 'review', 'Show unbilled counter receipts'],
    ['billing.receipt', 'books', 'admin', 'review', 'Prepare invoice for receipt 1'],
    ['billing.preorder', 'books', 'admin', 'review', 'Prepare a pre-order'],
    ['billing.fulfil', 'books', 'admin', 'review', 'Fulfil pre-order 2'],
    ['billing.cancel', 'books', 'admin', 'review', 'Cancel pre-order 2'],
    ['billing.credit', 'books', 'admin', 'review', 'Prepare credit note for billing document 3 line 1 amount ₹10'],
    ['billing.debit', 'books', 'admin', 'review', 'Prepare debit note for billing document 3'],
    ['billing.reprint', 'books', 'admin', 'read', 'Reprint billing document 3'],
  ],
})
