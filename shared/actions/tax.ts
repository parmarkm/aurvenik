import { register, route } from '../../modules/operations/index'
import { mentionsTax, taxPrompt } from '../taxPrompt'
import { definePack } from './contract'

// Resolve dated rules before general GST registration checks. No provider
// interprets an amount, a rate, a classification or the evidence behind it.
export const tax = definePack({
  owner: 'tax', workspace: 'Books',
  priority: [{ resolve: register('tax', taxPrompt, ({ action }) => {
    const review = action === 'add' || action === 'replace' || action === 'check'
    return route('books', review ? 'review' : 'read')
  }) }],
  routes: [],
  localOnly: [mentionsTax],
  local: [
    ['tax.rules', 'books', 'admin', 'read', 'Show GST rules'],
    ['tax.add', 'books', 'admin', 'review', 'Add GST rule'],
    ['tax.add', 'books', 'admin', 'review',
      'Add sale GST rule for BREAD at CAF retail HSN 1905 5% from 2026-04-01 through 2027-03-31'],
    ['tax.add', 'books', 'admin', 'review',
      'Add sale GST rule for Coffee at CAF cafe restaurant SAC 996331 5% from 2026-04-01 through 2027-03-31'],
    ['tax.replace', 'books', 'admin', 'review', 'Replace GST rule #1 from 2026-07-01 at 8%'],
    ['tax.order', 'books', 'admin', 'read', 'Explain the tax on this order'],
    ['tax.check', 'books', 'admin', 'review',
      'Check sale GST at CAF retail on 2026-05-01 for BREAD ₹105 inclusive goods delivery 27'],
    ['tax.check', 'books', 'admin', 'review',
      'Check sale GST at CAF cafe on 2026-05-01 for Coffee ₹100 exclusive restaurant performance 27 + BREAD ₹105 inclusive goods delivery 27 activity retail'],
    ['tax.check', 'books', 'admin', 'review', 'Check purchase GST'],
    ['tax.check', 'books', 'admin', 'review',
      'Check purchase GST at BAK bakery on 2026-05-01 for ING-0001 ₹1000 exclusive goods delivery 27'],
    ['tax.check', 'books', 'admin', 'review', 'Check transfer GST from BAK to CAF on 2026-05-01'],
    ['tax.history', 'books', 'admin', 'read', 'Show GST history'],
    ['tax.explain', 'books', 'admin', 'read', 'Explain GST check #2'],
  ],
})
