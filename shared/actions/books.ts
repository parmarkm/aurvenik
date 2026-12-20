import { register, route } from '../../modules/operations/index'
import { bookPrompt, mentionsBooks } from '../books/prompt'
import { definePack } from './contract'

export const books = definePack({
  owner: 'books', workspace: 'Books',
  priority: [{ resolve: register('books', bookPrompt, ({ action }) => {
    const read = ['chart', 'periods', 'history', 'entries', 'trial'].includes(action)
    return route('books', read ? 'read' : 'review')
  }) }],
  routes: [],
  localOnly: [mentionsBooks],
  local: [
    ['books.chart', 'books', 'admin', 'read', 'Show chart of accounts'],
    ['books.account', 'books', 'admin', 'review', 'Add asset account 1100 Bank'],
    ['books.account', 'books', 'admin', 'review', 'Add equity account 3000 Capital'],
    ['books.periods', 'books', 'admin', 'read', 'Show accounting periods'],
    ['books.period', 'books', 'admin', 'review', 'Open accounting period from 2026-04-01 to 2026-04-30'],
    ['books.history', 'books', 'admin', 'read', 'Show books history'],
    ['books.entries', 'books', 'admin', 'read', 'Show book entries'],
    ['books.opening', 'books', 'admin', 'review', 'Open balances on 2026-04-01 debit 1100 1000 credit 3000 1000'],
    ['books.journal', 'books', 'admin', 'review', 'Create journal on 2026-04-06 debit 5000 125.50 credit 1100 125.50'],
    ['books.reverse', 'books', 'admin', 'review', 'Reverse entry 6'],
    ['books.lock', 'books', 'admin', 'review', 'Lock accounting period starting 2026-04-01'],
    ['books.trial', 'books', 'admin', 'read', 'Show the opening trial balance'],
    ['books.trial', 'books', 'admin', 'read', 'Show trial balance for period starting 2026-04-01'],
    ['books.trial', 'books', 'admin', 'read', 'Explain ledger account 1100 for period starting 2026-04-01'],
    ['books.journal', 'books', 'admin', 'review',
      'Create journal on 2026-04-06 debit 5000 125.50 debit 5010 25 credit 1100 150.50 narration Supplies'],
    ['books.reverse', 'books', 'admin', 'review', 'Reverse entry 6 on 2026-04-07 reason Duplicate'],
    ['books.lock', 'books', 'admin', 'review', 'Lock accounting period starting 2026-04-01 reason Checked'],
  ],
})
