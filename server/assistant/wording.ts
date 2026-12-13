import { BasketError, type OrderIntent } from '../../shared/basket'
import { plural } from '../../shared/product-name'
import { menuKey } from '../../shared/products'

type Edit = Extract<OrderIntent, { operation: 'edit' }>
type Change = Edit['changes'][number]
type Action = Change['action']

const clear = /^(?:(?:clear|empty|reset) (?:the |this |my |current |entire |whole )*(?:order|basket|cart)|remove (?:everything|all items))$/
const greeting = /^(?:(?:can|could|would) you|can i (?:get|have)|i(?: would|'d) like|i want|give me) /
const please = /^please,? /
const serviceWords = {
  'Dine in': '(?:dine[ -]?in|eat[ -]?in|for here)',
  Takeaway: '(?:take[ -]?away|take[ -]?out|to go|pick[ -]?up|carry[ -]?out)',
}

function requestText(prompt: string) {
  return menuKey(prompt).replaceAll('’', "'").replace(/[.?!]+$/, '')
    .replace(please, '').replace(greeting, '').replace(please, '')
    .replace(/,? (?:please|thanks|thank you)$/, '')
}

function withoutService(text: string, service: Edit['service']) {
  if (!service) return text
  const mode = '(?:(?:change|switch|set) (?:the service |service )?to |make (?:it|that) |for )?' + serviceWords[service]
  const start = new RegExp('^' + mode + '(?:$|[,:] ?| (?:and )?)')
  const end = new RegExp('(?:, ?| (?:and )?)' + mode + '$')
  if (start.test(text)) return text.replace(start, '')
  if (end.test(text)) return text.replace(end, '')
  throw new BasketError('Check the service. Specify dine in or takeaway once.')
}

const small = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
]
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function countPattern(quantity: number) {
  const units = quantity % 10
  const number = small[quantity] ?? tens[Math.floor(quantity / 10)] + (units ? '[ -]' + small[units] : '')
  return '(?:' + quantity + '|' + number + (quantity === 1 ? '|an?' : '') + ')'
}

function literal(name: string) {
  return name.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&')
}

function countedItem(item: string, count: string) {
  const before = count + '(?: | ?[x×] ?)' + item
  const after = item + ' ?[x×] ?' + count
  return '(?:' + before + '|' + after + ')'
}

function addItem(item: string, quantity: number) {
  const count = countPattern(quantity)
  const single = quantity === 1 ? '|(?:the |another )?' + item : ''
  return '(?:' + countedItem(item, count) + '|' + count + ' more ' + item + single + ')'
}

function setItem(item: string, quantity: number) {
  const count = countPattern(quantity)
  const target = '(?:the )?(?:quantity of )?' + item + '(?: quantity)? to ' + count
  return '(?:' + countedItem(item, count) + '|' + target + ')'
}

const verbs = {
  add: '(?:add|order|include|put in) ',
  remove: '(?:remove|delete|drop|take off) ',
  set: '(?:make (?:it|that)|change|set|update) ',
}

// Each match consumes one complete phrase in order. Product names are literal
// text. Omitted verbs inherit the preceding action, starting with a new item.
function itemPattern(change: Change, previous: Action) {
  const name = menuKey(change.name)
  const item = '(?:' + literal(name) + '|' + literal(plural(name)) + ')'
  const verb = '(?:' + verbs[change.action] + ')' + (change.action === previous ? '?' : '')
  if (change.action === 'remove') return verb + '(?:the |all (?:the )?)?' + item
  if (change.action === 'set') return verb + setItem(item, change.quantity)
  return verb + addItem(item, change.quantity)
}

const separator = /^(?: ?[,;] ?(?:and )?| ?[+&] ?| (?:and|plus) )/

function coversItems(text: string, changes: Change[]) {
  let previous: Action = 'add'
  let rest = text
  for (const [index, change] of changes.entries()) {
    if (index && !separator.test(rest)) return false
    if (index) rest = rest.replace(separator, '')
    const pattern = new RegExp('^' + itemPattern(change, previous) + '(?=$|[ ,;+&])')
    const match = pattern.exec(rest)
    if (!match) return false
    rest = rest.slice(match[0].length)
    previous = change.action
  }
  return rest === ''
}

export function verifyWording(intent: OrderIntent, prompt: string) {
  const request = requestText(prompt)
  if (intent.operation === 'clear' && !clear.test(request)) {
    throw new BasketError('To remove every item, ask to clear the order.')
  }
  if (intent.operation !== 'edit') return
  const items = withoutService(request, intent.service)
  if (!coversItems(items, intent.changes)) {
    throw new BasketError('Which items and quantities? Use full menu names. To remove part of a line, set its new quantity.')
  }
}
