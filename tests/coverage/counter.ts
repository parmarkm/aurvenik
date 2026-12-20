import { actions, combine, controlled, sample, type Routes } from './contract'

const counter = (first: string, ...others: string[]) => actions('counter', 'review', first, ...others)
const holding = (text: string) => sample('counter', 'review', 'hold', text)

export const counterRoutes: Routes = {
  'POST /api/carts/claim': controlled('The current browser claims the live cart during reservation.',
    counter('order')),
  'POST /api/carts/unclaim': controlled('The browser releases its lease on a session transition.'),
  'GET /api/carts': actions('counter', 'read', 'cart.list'),
  'POST /api/carts/recover': counter('cart.recover'),
  'POST /api/carts/release': counter('cart.release'),
  'PUT /api/stock/reservation': combine(counter('order', 'counter.scan', 'counter.clear'),
    actions('counter', 'read', 'counter.current')),
  'GET /api/menu': actions('menu', 'read', 'browse.menu', 'browse.archived'),
  'PUT /api/menu': actions('menu', 'review', 'menu', 'menuStock'),
  'GET /api/sales/today': combine(
    actions('counter', 'read', 'browse.receipts', 'browse.average', 'sales.today', 'sales.products.today', 'sales.receipt.today'),
    actions('counter', 'manual', 'sales.receipt.today')),
  'POST /api/checkout': controlled('The cashier confirms cash received before a sale can post.', counter('counter.cash')),
  'POST /api/holds/claim': holding('Resume Table 4'),
  'POST /api/holds/release': counter('counter.return'),
  'GET /api/holds/:operationId/ticket': controlled('The operator approves physical ticket delivery.',
    actions('counter', 'manual', 'hold')),
  'GET /api/holds': actions('counter', 'read', 'counter.list'),
  'POST /api/holds': holding('Hold this order as Table 4'),
  'POST /api/holds/discard': holding('Discard Table 4'),
  'GET /api/closing/shortages': actions('closing', 'read', 'closing.shortages', 'closing.report'),
  'PUT /api/closing/shortages': actions('closing', 'review', 'closing.shortage'),
  'GET /api/closing': actions('closing', 'read', 'closing.current', 'closing.previous', 'closing.saved',
    'closing.refresh', 'closing.settings'),
  'PUT /api/closing/settings': actions('closing', 'review', 'closing.cutoff', 'closing.signer'),
  'PUT /api/closing/submit': actions('closing', 'review', 'closing.cash', 'closing.count', 'closing.submit'),
  'PUT /api/closing/sign': controlled('Only the designated second signer can attest the count.',
    actions('closing', 'review', 'closing.sign')),
}
