import { readinessPrompt, mentionsReadiness } from '../readinessPrompt'
import { register, route } from '../../modules/operations/index'
import { cartPrompt, mentionsCartPrompt } from '../cartPrompt'
import { cancellationPrompt, counterPrompt, kitchenReview, mentionsCancellation } from '../counterPrompt'
import { mentionsTenderPrompt, tenderPrompt } from '../tenderPrompt'
import { browse } from './browse'
import { definePack } from './contract'

export const counter = definePack({
  owner: 'counter', workspace: 'Counter',
  routes: [
    register('counter.readiness', readinessPrompt, () => route('order', 'read')),
    register('cart', cartPrompt, ({ action }) =>
      route('hold', action === 'list' ? 'read' : 'review', action === 'release' ? 'admin' : 'counter')),
    register('counter', counterPrompt, ({ task, action }) =>
      route(task, action === 'current' || action === 'list' ? 'read' : 'review')),
    register('counter.cancellation', cancellationPrompt, request => route('hold', request.key ? 'read' : 'review')),
    register('counter.amend', kitchenReview, () => route('order', 'review')),
    register('counter.payment', tenderPrompt, () => route('order', 'review')),
    browse('sales'),
  ],
  localOnly: [mentionsReadiness, mentionsCancellation, mentionsCartPrompt, mentionsTenderPrompt, text => /\b(?:scan|add|barcode)\b.*\bp\d+\b/i.test(text)],
  local: [
    ['counter.readiness', 'order', 'counter', 'read', 'Can I charge this order?'],
    ['counter.readiness', 'order', 'counter', 'read', 'Check this basket again.'],
    ['counter.readiness', 'order', 'counter', 'read', 'Recheck the order for Table 4.'],
    ['counter.current', 'order', 'counter', 'read', 'Show current order'],
    ['counter.scan', 'order', 'counter', 'review', 'Add barcode P000001'],
    ['counter.list', 'hold', 'counter', 'read', 'Show held orders'],
    ['counter.cancellation', 'hold', 'counter', 'review', 'Review kitchen cancellation for Table 4'],
    ['counter.cancellation', 'hold', 'counter', 'review', 'Discard Table 4'],
    ['counter.cancellation', 'hold', 'counter', 'read', 'Show kitchen cancellation for ticket 42'],
    ['counter.amend', 'order', 'counter', 'review', 'Review kitchen amendment for Table 4'],
    ['counter.return', 'order', 'counter', 'review', 'Put back resumed order'],
    ['cart.list', 'hold', 'counter', 'read', 'Show open carts'],
    ['cart.recover', 'hold', 'counter', 'review', 'Recover cart AB12CD34'],
    ['cart.release', 'hold', 'admin', 'review', 'Release cart AB12CD34'],
    ['counter.clear', 'order', 'counter', 'review', 'Clear current order'],
    ['counter.cash', 'order', 'counter', 'review', 'Review cash checkout'],
    ['counter.payment', 'order', 'counter', 'review', 'Review UPI checkout'],
    ['counter.payment', 'order', 'counter', 'review', 'Review sandbox UPI checkout'],
    ['counter.payment', 'order', 'counter', 'review', 'Review card checkout'],
    ['counter.payment', 'order', 'counter', 'review', 'Review split checkout'],
    ['counter.payment', 'order', 'counter', 'review', 'Review split checkout with ₹100 cash and ₹200 UPI'],
    ['browse.receipts', 'sales', 'counter', 'read', 'List today’s receipts'],
    ['browse.average', 'sales', 'counter', 'read', 'Show average order value today'],
  ],
  model: [
    ['order', 'order', 'counter', 'review', 'Two teas, takeaway'],
    ['order', 'order', 'counter', 'review', 'Make that one tea'],
    ['order', 'order', 'counter', 'review', 'Remove the loaf'],
    ['order', 'order', 'counter', 'review', 'Add barcode 00123456'],
    ['hold', 'hold', 'counter', 'review', 'Hold this order as Table 4'],
    ['hold', 'hold', 'counter', 'review', 'Resume Table 4'],
    ['hold', 'hold', 'counter', 'manual', 'Reprint KOT for Table 4'],
    ['sales.today', 'sales', 'counter', 'read', 'How much did we sell today?'],
    ['sales.products.today', 'sales', 'counter', 'read', 'Give me the product by sales for today'],
    ['sales.receipt.today', 'sales', 'counter', 'read', 'Show receipt 1'],
    ['sales.receipt.today', 'sales', 'counter', 'manual', 'Print latest invoice'],
  ],
})
