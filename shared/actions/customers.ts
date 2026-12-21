import { register, route } from '../../modules/operations/index'
import { customerPrompt, erasurePrompt, mentionsCustomer } from '../customerPrompt'
import { definePack } from './contract'

// Protect pasted identifiers even with spaces, punctuation or Unicode digits.
function privateIdentifier(text: string) {
  if (/\S\s*@\s*[\p{Nd}.-]*\p{L}/u.test(text)) return true
  const compact = text.replace(/[\s\p{P}\p{S}]+/gu, '')
  return /\p{Nd}{2}[a-z]{5}\p{Nd}{4}[a-z][a-z\p{Nd}]z[a-z\p{Nd}]/iu.test(compact)
}

// Keep formatted international numbers local, including non-ASCII digits.
// A labelled product barcode only exempts its own digits, never a second number.
function privateContact(value: string) {
  const text = value.normalize('NFKC').replace(/\p{Cf}/gu, '').trim()
  if (privateIdentifier(text)) return true
  if (/\b(?:phone|mobile)(?:\b|(?=\p{Nd}))/iu.test(text)) return true
  const rest = text.replace(/^(?:add (?:\d+ of )?|assign |scan )barcode \d{6,18}(?=[.?!]?$| to )/i, 'barcode ')
  return /\p{Nd}(?:[\s\p{P}\p{S}]*\p{Nd}){7}/u.test(rest)
}

export const customers = definePack({
  owner: 'customers', workspace: 'Counter',
  priority: [{
    resolve: register('customers.erase', text => erasurePrompt(text) || undefined, () => route('order', 'manual', 'admin')),
  }, {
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
    ['customers.erase', 'order', 'admin', 'manual', 'Review customer erasure'],
    ['customers.link', 'order', 'counter', 'review', 'Link customer to this order'],
    ['customers.unlink', 'order', 'counter', 'review', 'Continue as walk-in'],
  ],
})
