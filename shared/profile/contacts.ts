import { z } from 'zod'
import { line } from './details'

export const addressUses = ['registered', 'corporate', 'correspondence'] as const
export const addressFields = {
  Street: 'street address', City: 'city', District: 'district', State: 'state', Pin: 'PIN', Country: 'country',
}
export const phone = line(32).refine(value =>
  /^\+?[\d ()-]+$/.test(value) && /^\d{7,15}$/.test(value.replace(/\D/g, '')), 'Enter a phone number with 7–15 digits.')
export const email = z.email('Enter a valid email address.').max(254)
const site = z.url({ protocol: /^https?$/, error: 'Use a website starting with https:// or http://.' })
  .max(500).refine(value => URL.canParse(value) && !new URL(value).username && !new URL(value).password, 'Remove credentials from the address.')

const addresses = Object.fromEntries(addressUses.flatMap(use =>
  Object.keys(addressFields).map(key => [use + key, key === 'Pin'
    ? z.string().regex(/^[1-9]\d{5}$/, 'Enter a six-digit Indian PIN.')
    : line(key === 'Street' ? 200 : 90)] as const)))

export const contacts = z.strictObject({
  ...addresses, phone, alternate: phone, whatsapp: phone, email, accountsEmail: email, website: site,
}).partial()
