import { register, route } from '../../modules/operations/index'
import { customerPrompt, mentionsCustomer } from '../customerPrompt'
import { definePack } from './contract'

// Keep formatted international numbers local, including non-ASCII digits.
// A labelled product barcode only exempts its own digits, never a second number.
function privateContact(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').trim()
  if (/\b(?:phone|mobile)(?:\b|(?=\p{Nd}))/iu.test(text)) return true
  const rest = text.replace(/^(?:add (?:\d+ of )?|assign |scan )barcode \d{6,18}(?=[.?!]?$| to )/i, 'barcode ')
  return /\p{Nd}(?:[\s\p{P}\p{S}]*\p{Nd}){7}/u.test(rest)
}

export const customers = definePack({
  owner: 'customers', workspace: 'Counter',
  priority: [{
    claim: mentionsCustomer,
    resolve: register('customers', customerPrompt, ({ action }) => {
      if (action === 'find' || action === 'history') return route('order', 'read')
      return route('order', action === 'verify' ? 'manual' : 'review')
    }),
  }],
  routes: [],
  localOnly: [privateContact],
  local: [
    ['customers.find', 'order', 'counter', 'read', 'Find this consenting customer'],
    ['customers.create', 'order', 'counter', 'review', 'Add a customer'],
    ['customers.edit', 'order', 'counter', 'review', 'Edit customer'],
    ['customers.permissions', 'order', 'counter', 'review', 'Review customer permissions'],
    ['customers.history', 'order', 'counter', 'read', 'Show customer order history'],
    ['customers.verify', 'order', 'counter', 'manual', 'Verify customer phone'],
    ['customers.link', 'order', 'counter', 'review', 'Link customer to this order'],
    ['customers.unlink', 'order', 'counter', 'review', 'Continue as walk-in'],
  ],
})
