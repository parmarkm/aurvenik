import { register, route } from '../../modules/operations/index'
import { closingPrompt, shortageReportPrompt } from '../closingPrompt'
import { definePack } from './contract'

export const closing = definePack({
  owner: 'closing', workspace: 'Night close',
  routes: [
    register('closing', shortageReportPrompt, () => route('closing', 'read', 'reviewStock')),
    register('closing', closingPrompt, ({ action }) => {
      if (action === 'shortage') return route('closing', 'review', 'reviewStock')
      const admin = ['cutoff', 'signer', 'settings'].includes(action)
      const read = ['current', 'previous', 'saved', 'refresh', 'settings', 'shortages'].includes(action)
      return route('closing', read ? 'read' : 'review', admin ? 'admin' : 'counter')
    }),
  ],
  localOnly: [
    text => /\b(?:signer|cutoff|counted cash|(?:bakery|outlet) count for batch|night close|saved close)\b/i.test(text),
    text => /\breconcile\b.*\bcollections?\b/i.test(text),
    text => /\bshortages?(?:\b|(?=[\d_]))/i.test(text),
  ],
  local: [
    ['closing.current', 'closing', 'counter', 'read', 'Open night close'],
    ['closing.current', 'closing', 'counter', 'read', "Reconcile today's collections"],
    ['closing.previous', 'closing', 'counter', 'read', 'Show previous night close'],
    ['closing.saved', 'closing', 'counter', 'read', 'Open saved close for {yesterday}'],
    ['closing.refresh', 'closing', 'counter', 'read', 'Recount night close'],
    ['closing.shortages', 'closing', 'counter', 'read', 'Show stock shortages'],
    ['closing.report', 'closing', 'reviewStock', 'read', 'Review stock shortages'],
    ['closing.report', 'closing', 'reviewStock', 'read', 'Review shortage 12'],
    ['closing.shortage', 'closing', 'reviewStock', 'review', 'Mark shortage #1 as found'],
    ['closing.shortage', 'closing', 'reviewStock', 'review', 'Confirm shortage #1 as missing'],
    ['closing.cash', 'closing', 'counter', 'review', 'Set counted cash to ₹300.50'],
    ['closing.count', 'closing', 'counter', 'review', 'Set bakery count for batch 1 to 3'],
    ['closing.count', 'closing', 'counter', 'review', 'Set outlet count for batch 1 to 2'],
    ['closing.cutoff', 'closing', 'admin', 'review', 'Set trading day cutoff to 02:00'],
    ['closing.signer', 'closing', 'admin', 'review', 'Set second signer to owner'],
    ['closing.submit', 'closing', 'counter', 'review', 'Review night close'],
    ['closing.sign', 'closing', 'counter', 'review', 'Sign night close'],
    ['closing.settings', 'closing', 'admin', 'read', 'Open night close settings'],
    ['closing.shortage', 'closing', 'reviewStock', 'review', 'Mark 1 unit of shortage #1 as found because Shelf check'],
    ['closing.shortage', 'closing', 'reviewStock', 'review', 'Confirm shortage #1 as missing because Second count'],
  ],
})
