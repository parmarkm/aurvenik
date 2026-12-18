import { z } from 'zod'
import { billInputSchema } from './materialBills'
import type { DocumentDraft, DocumentKind } from './purchaseDocument'

const months = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december']

// Supplier dates follow the local day/month/year convention. Never infer a century.
export function documentDate(value: string) {
  const match = /^(\d{1,2}|\d{4})[-/. ](\d{1,2}|[a-z]{3,9})[-/. ](\d{4}|\d{1,2})$/i.exec(value.trim())
  if (!match) return
  const [, first, middle, last] = match
  const name = middle.toLowerCase()
  const month = Number(middle) || months.findIndex(m => m === name || m.slice(0, 3) === name) + 1
  const [year, day] = first.length === 4 ? [first, last] : [last, first]
  return z.iso.date().safeParse([year, String(month).padStart(2, '0'), day.padStart(2, '0')].join('-')).data
}

// Strip thousands separators only when their placement is consistent with INR or western grouping.
export function decimal(value: string, digits: number) {
  const [whole, fraction = '', ...extra] = value.split('.')
  if (extra.length || fraction.replace(/0+$/, '').length > digits || !/^\d*$/.test(fraction)) return
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})$/.test(whole)) return
  const amount = Number(whole.replaceAll(',', '') + fraction.slice(0, digits).padEnd(digits, '0'))
  if (Number.isSafeInteger(amount)) return amount
}

export function numericText(line: string) {
  return line.replace(/(?:₹|\b(?:rs\.?|inr))\s*(?=\d)/gi, '').replace(/(\d)\s+%/g, '$1%')
}

const headings = {
  invoice: /^(?:tax )?(?:invoice|inv\.?|bill)\s/i,
  quote: /^(?:quotation|quote)\s/i,
  order: /^(?:purchase order|p\.?o\.?|order)\s/i,
  indent: /^(?:(?:purchase |material )?(?:requisition|indent))\s/i,
}

function reference(text: string, kind: DocumentKind) {
  const heading = text.replace(/^([a-z. ]+)(?=[:#])/i, '$1 ')
  const raw = heading.replace(headings[kind], '')
  if (raw === heading) return
  const ref = raw.replace(/^(?:no\.?|number|ref(?:erence)?\.?)?(?:\s*[:#]\s*|\s+|$)/i, '').trim()
  if (/^(?:no\.?|number|date|ref(?:erence)?)$/i.test(ref) || /\s/.test(ref)) return
  return billInputSchema.shape.invoiceNumber.safeParse(ref).data
}

type Field = 'supplier' | 'reference' | 'date' | 'validUntil' | 'neededBy' | 'total'
type Header = [Field, string | number | undefined]
const dates = [
  ['validUntil', /^(?:offer )?valid (?:until|till|through)\b/i],
  ['neededBy', /^(?:(?:needed|required|deliver) (?:on|by)|delivery date)\b/i],
  ['date', /^(?:(?:tax invoice|invoice|inv\.?|bill|quote|quotation|order|purchase order|po|indent|issue) )?dated?\b/i],
] as const

function readField(text: string, kind: DocumentKind): Header | undefined {
  if (/^(?:supplier|vendor|seller) (?:address|gstin|mobile|contact|details|phone|code)\b/i.test(text)) return
  const vendor = /^(?:supplier|vendor|seller|issued by|from)(?: name)?\b\s*[:#-]?\s*(.+)$/i.exec(text)
  if (vendor) return ['supplier', billInputSchema.shape.supplier.safeParse(vendor[1]).data]
  const total = /^(?:grand total|net payable|amount payable|invoice total|total(?: amount)?)\b\s*[:=]?\s*([\d,.]+)$/i.exec(numericText(text))
  if (total) return ['total', decimal(total[1], 2)]
  for (const [field, pattern] of dates) {
    if (pattern.test(text)) return [field, documentDate(text.replace(pattern, '').replace(/^\s*[:#-]?\s*/, ''))]
  }
  const ref = reference(text, kind)
  if (ref) return ['reference', ref]
}

function splitHeading(text: string) {
  if (!/^(?:supplier|vendor|from|seller|tax invoice|invoice|inv|bill|quote|quotation|po|purchase order|order|indent)\b/i.test(text)) {
    return [text]
  }
  // An invoice reference and its date often share the same PDF row.
  return text.split(/ (?=(?:(?:invoice|quotation|po) )?date\b|(?:invoice|quotation|po) (?:no\.?|#|number))/i)
}

// Conflicting page headers can mean that more than one document was scanned.
export function captureHeader(draft: DocumentDraft, kind: DocumentKind) {
  const seen = new Map<Field, string | number | undefined>()
  return (line: string) => {
    let matched = false
    const parts = line.split(/\s*[|;]\s*/).flatMap(splitHeading)
    for (const text of parts) {
      const field = readField(text, kind)
      if (!field) continue
      matched = true
      const [key, value] = field
      if (value === undefined || (seen.has(key) && value !== seen.get(key))) {
        delete draft[key]
        draft.warnings.push('Check the ' + key + ' field. It is unclear or appears with different values.')
        seen.set(key, undefined)
      } else {
        Object.assign(draft, { [key]: value })
        seen.set(key, value)
      }
    }
    return matched
  }
}
