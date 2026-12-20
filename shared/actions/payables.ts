import { register, route } from '../../modules/operations/index'
import { mentionsPayable, payablePrompt } from '../payablePrompt'
import { definePack } from './contract'

export const payables = definePack({
  owner: 'payables', workspace: 'Books',
  priority: [{ resolve: register('payables', payablePrompt, ({ action }) => {
    const read = ['overview', 'statement', 'unbilled', 'itc', 'history'].includes(action)
    return route('books', read ? 'read' : 'review')
  }) }],
  routes: [],
  localOnly: [mentionsPayable],
  local: [
    ['payables.overview', 'books', 'admin', 'read', 'Open payables'],
    ['payables.overview', 'books', 'admin', 'read', 'Show payables and ITC'],
    ['payables.statement', 'books', 'admin', 'read', 'How much do we owe this supplier and how much tax is pending?'],
    ['payables.statement', 'books', 'admin', 'read', 'How much do we owe City Mill and how much tax is pending?'],
    ['payables.statement', 'books', 'admin', 'read', 'Show supplier statement for City Mill'],
    ['payables.unbilled', 'books', 'admin', 'read', 'Show unbilled deliveries'],
    ['payables.itc', 'books', 'admin', 'read', 'Show pending ITC'],
    ['payables.history', 'books', 'admin', 'read', 'Show payables history'],
    ['payables.setup', 'books', 'admin', 'review', 'Set up payable accounts'],
    ['payables.accrue', 'books', 'admin', 'review', 'Accrue delivery DN-01'],
    ['payables.postBill', 'books', 'admin', 'review', 'Post supplier invoice CM-01'],
    ['payables.payment', 'books', 'admin', 'review', 'Record payment for invoice CM-01 amount ₹200'],
    ['payables.payment', 'books', 'admin', 'review', 'Record payment for invoice CM-01 amount ₹200 on 2026-12-20'],
    ['payables.advance', 'books', 'admin', 'review', 'Record supplier advance for City Mill amount ₹100'],
    ['payables.applyAdvance', 'books', 'admin', 'review', 'Apply supplier advance to invoice CM-01'],
    ['payables.credit', 'books', 'admin', 'review', 'Record credit note for invoice CM-01'],
    ['payables.debit', 'books', 'admin', 'review', 'Record debit note for invoice CM-01'],
    ['payables.return', 'books', 'admin', 'review', 'Return goods for invoice CM-01 line 1'],
    ['payables.reviewITC', 'books', 'admin', 'review', 'Review ITC for invoice CM-01 line 1'],
    ['payables.claimITC', 'books', 'admin', 'review', 'Claim ITC for invoice CM-01 line 1'],
    ['payables.reverseITC', 'books', 'admin', 'review', 'Reverse ITC for invoice CM-01 line 1'],
    ['payables.reclaimITC', 'books', 'admin', 'review', 'Reclaim ITC for invoice CM-01 line 1'],
  ],
})
