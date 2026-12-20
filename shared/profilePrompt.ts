import type { ProfileSection } from './profile'
import { documentPrompt, mentionsProfileDocument } from './profile/documentPrompt'
import { licencePrompt } from './profile/licencePrompt'
import { privatePrompt } from './staffPrompt'

export type ProfileIntent = {
  section: ProfileSection
  action: 'show' | 'edit'
  values?: Record<string, string>
  filter?: 'signatories' | 'gst' | 'expiry' | 'gaps' | 'extract'
  site?: string
  days?: number
  recordId?: string
}

function mentionsBank(request: string) {
  return /\b(?:banks?|banking|net ?banking|ifsc|upi|vpa|otp|cvv|mpin|iban|swift code|payment gateway|merchant id)(?:\b|(?=\d))/i.test(request)
    || /\b(?:a\/c|acct|account (?:holder|no|number|details)|(?:savings?|current|payment|collection) accounts?)\b/i.test(request)
}

// Joining “number 0001 please” can mimic a tax identifier. Exempt only an entire
// short receipt request. Mixed instructions and longer numbers still pass all checks.
const shortReceipt = /^(?:please )?(?:show|print|reprint|find|get|open) (?:today(?:['’]s)? )?(?:bill|receipt|invoice|order) (?:number )?#?\d{1,6}(?: please)?[?!.]*$/i

// Restrict partial requests as well as pasted identifiers to the local application.
export function mentionsProfile(text: string) {
  const request = text.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[_\s-]+/g, ' ')
  if (shortReceipt.test(request.trim())) return false
  // Only discount an explicitly labelled product code in established POS and menu requests.
  const withoutBarcode = request.replace(/^(?:add (?:\d+ of )?|assign |scan )barcode \d{6,18}\b/i, 'barcode ')
  const compact = withoutBarcode.replace(/[\s\p{P}]+/gu, '')
  return mentionsBank(request) || mentionsProfileDocument(request)
    || /\b(?:cin|pan|tan|din|epfo|esic|udyam|msme|fssai|gstn)(?:\b|(?=\d))/i.test(request)
    || /\b(?:profile|directors?|signator(?:y|ies)|registrations?|licen[cs]es?|incorporation|statutory|registered office|corporate|correspondence|whatsapp|mobile|e ?mail)\b/i.test(request)
    || /[a-z]{5}\d{4}[a-z]|[a-z]{4}\d{5}[a-z]|[a-z]{4}0[a-z\d]{6}|[ul]\d{5}[a-z]{2}\d{4}[a-z]{3}\d{6}|\d{7}/i.test(compact)
    || /\S+@\S+/.test(request)
}

const fields: Record<string, string> = {
  abbreviation: 'abbreviation', cin: 'cin', pan: 'pan', tan: 'tan',
  'nature of business': 'nature', 'incorporation date': 'incorporationDate', 'financial year start': 'yearStart',
}
const months = 'january february march april may june july august september october november december'.split(' ')

function detailValue(field: string, value: string) {
  if (field === 'yearStart') {
    const number = months.indexOf(value.toLowerCase()) + 1
    return number ? String(number).padStart(2, '0') : value.padStart(2, '0')
  }
  return ['cin', 'pan', 'tan'].includes(field) ? value.toUpperCase() : value
}

function details(request: string): ProfileIntent | undefined {
  const open = /^(show|open|view|edit) (?:the |our )?company (?:profile|information|details)$/iu.exec(request)
  if (open) return { section: 'details', action: open[1].toLowerCase() === 'edit' ? 'edit' : 'show' }
  const set = /^(?:set|change) (?:the |our )?company (.+?) to (.+)$/iu.exec(request)
  if (!set) return
  const key = set[1].toLowerCase()
  if (!Object.hasOwn(fields, key)) return
  const field = fields[key]
  return { section: 'details', action: 'edit', values: { [field]: detailValue(field, set[2]) } }
}

const contactFields: Record<string, string> = {
  phone: 'phone', 'primary phone': 'phone', 'alternate phone': 'alternate', whatsapp: 'whatsapp',
  email: 'email', 'official email': 'email', 'accounts email': 'accountsEmail', website: 'website',
}

function contactField(key: string) {
  if (Object.hasOwn(contactFields, key)) return contactFields[key]
  const address = /^(registered|corporate|correspondence) (?:office )?(street|city|district|state|pin|country)$/.exec(key)
  if (address) return address[1] + address[2][0].toUpperCase() + address[2].slice(1)
}

function contacts(request: string): ProfileIntent | undefined {
  const open = /^(show|open|view|edit) (?:the |our )?company (?:contacts|addresses)$/iu.exec(request)
  if (open) return { section: 'contacts', action: open[1].toLowerCase() === 'edit' ? 'edit' : 'show' }
  const set = /^(?:set|change) (?:the |our )?company (.+?) to (.+)$/iu.exec(request)
  const clear = /^clear (?:the |our )?company (.+)$/iu.exec(request)
  const target = set ?? clear
  if (!target) return
  const key = contactField(target[1].toLowerCase())
  if (key) return { section: 'contacts', action: 'edit', values: { [key]: target[2] ?? '' } }
}

function directors(request: string): ProfileIntent | undefined {
  if (/^(?:show|list|view) (?:the |our )?(?:authori[sz]ed )?signatories$/iu.test(request)) {
    return { section: 'directors', action: 'show', filter: 'signatories' }
  }
  if (/^(?:show|list|view|edit) (?:the |our )?(?:company )?directors?$/iu.test(request)) {
    return { section: 'directors', action: 'show' }
  }
  const add = /^add (?:a )?(?:company )?director(?: (\p{L}[\p{L}\p{M} .’'-]*))?$/iu.exec(request)
  if (!add) return
  if (!add[1]) return { section: 'directors', action: 'edit' }
  if (/\b(?:and|or|then|with|as|din|signatory|approve|save|confirm)\b/iu.test(add[1])) return
  return { section: 'directors', action: 'edit', values: { name: add[1] } }
}

// Bank prompts can open the empty form or the masked list. Only the Owner selects an existing record.
function banks(request: string): ProfileIntent | undefined {
  if (/^add (?:a )?(?:company )?bank account$/iu.test(request)) return { section: 'banks', action: 'edit' }
  if (/^(?:show|list|view|edit) (?:the |our )?(?:company )?bank accounts?$/iu.test(request)) {
    return { section: 'banks', action: 'show' }
  }
}

// Only an explicitly addressed postal code can pass the credential guard.
const postal = /^(?:set|change) (?:the |our )?company (?:registered|corporate|correspondence) (?:office )?pin to \d{6}$/iu

const chained = /\b(?:and|then|also) (?:save|confirm|approve|submit|set|change|update|add|create|show|open|edit|remove|print|delete|link)\b/iu

export function profilePrompt(text: string): ProfileIntent | undefined {
  if (text.length > 500 || /[\r\n;]/u.test(text)) return
  const request = text.trim().replace(/ +/g, ' ').replace(/^please /iu, '').replace(/[?.]$/, '')
  if (chained.test(request) || (privatePrompt(text) && !postal.test(request))) return
  if (mentionsProfileDocument(request)) return documentPrompt(request)
  if (mentionsBank(request)) return banks(request)
  return details(request) ?? contacts(request) ?? directors(request) ?? licencePrompt(request)
}

export function profileOperation(text: string) {
  const intent = profilePrompt(text)
  if (!intent) return
  if (intent.filter === 'extract') return { action: 'extract', read: true }
  const read = intent.action === 'show'
  return { action: read ? 'show.' + intent.section : intent.section, read }
}
