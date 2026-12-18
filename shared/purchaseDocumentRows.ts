import { materialAlias, type MaterialItem } from './materialCatalog'
import { materialAmount } from './materials'
import { billLineSchema } from './materialBills'
import { decimal, documentDate } from './purchaseDocumentFields'
import { linePrices, type tableHeader } from './purchaseDocumentPrices'
import type { DocumentDraft, DocumentKind } from './purchaseDocument'

type Header = ReturnType<typeof tableHeader>
type Line = DocumentDraft['lines'][number]
type Match = (text: string) => MaterialItem | undefined

// Only the exact catalog identifier or the full name can choose an item.
// A code followed by a description must agree with that description.
export function catalogMatch(items: readonly MaterialItem[]): Match {
  const keys = new Map<string, MaterialItem | undefined>()
  for (const item of items) {
    for (const value of [item.name, item.code, item.gtin]) {
      if (!value) continue
      const key = materialAlias(value)
      keys.set(key, keys.has(key) && keys.get(key) !== item ? undefined : item)
    }
  }
  return text => {
    const name = materialAlias(text)
    if (keys.has(name)) return keys.get(name)
    const [first, ...rest] = name.split(' ')
    const coded = keys.get(materialAlias(first))
    if (coded && keys.get(materialAlias(rest.join(' '))) === coded) return coded
  }
}

function identify(prefix: string, find: Match, header: Header) {
  let name = prefix.replace(/\s*(?:qty\.?|quantity)\s*[:=]?\s*$/i, '').trim()
  if (header?.hsn) {
    // Never read the HSN itself as a quantity when only the column header supplies a unit.
    const hsn = /(?:\s(?:hsn\s*)?\d{4}(?:\d{2}){0,2}$|^\d{4}(?:\d{2}){0,2}\s)/i
    if (!hsn.test(name)) return
    name = name.replace(hsn, '')
  }
  const exact = find(name)
  const numbered = find(name.replace(/^(?:#?\d{1,3}[.)]?\s+|[•*]\s*)/, ''))
  if (exact && numbered && exact !== numbered) return
  return exact ?? numbered
}

function measure(text: string, unit: string, item: MaterialItem) {
  const isCount = /^(?:units?|pcs?|pieces?|nos?\.?|each)$/i.test(unit)
  if ((item.kind === 'packaging') !== isCount) return
  const kg = unit.toLowerCase().startsWith('k')
  const quantity = materialAmount.safeParse(decimal(text, kg ? 3 : 0)).data
  if (quantity) return { item, quantity, scale: kg ? 1000 : 1 }
}

const quantityUnit = /\s(\d[\d,.]*)\s*(kilograms?|kgs?|grams?|gms?|g|units?|pcs?|pieces?|nos?\.?|each)(?=\s|$)/gi
const bareQuantity = /\s(\d[\d,.]*)(?=\s|$)/g

function extractQuantity(row: string, find: Match, header: Header) {
  const explicit = [...row.matchAll(quantityUnit)]
  if (explicit.length > 1) return
  const matches = explicit.length || !header?.unit ? explicit : [...row.matchAll(bareQuantity)]
  for (const match of matches) {
    const item = identify(row.slice(0, match.index), find, header)
    if (!item) continue
    const amount = measure(match[1], match[2] ?? header?.unit, item)
    const tail = row.slice(match.index + match[0].length)
    if (/^\s*(?:lit(?:re|er)s?|ltrs?|l|ml|packs?|bags?|cartons?|doz(?:en)?|boxes|bottles?|lb|oz)\b/i.test(tail)) return
    if (amount) return { ...amount, tail }
  }
}

function extractLot(price: string, line: Line, warn: (text: string) => void) {
  const lot = /\b(?:lot|batch)(?: no\.?)?[\s:#=]+([^\s]+)/i
  const expiry = /\b(?:exp(?:iry|ires)?\.?|best before)(?: date)?[\s:=]+([^\s]+)/i
  const lotText = lot.exec(price)?.[1]
  const expires = expiry.exec(price)?.[1]
  if (lotText) {
    line.lot = billLineSchema.shape.lot.safeParse(lotText).data
    if (!line.lot) warn('check the supplier lot.')
  }
  if (expires) {
    line.expiry = documentDate(expires)
    if (!line.expiry) warn('check the expiry date.')
  }
  return price.replace(lot, ' ').replace(expiry, ' ')
}

function assignPrices(line: Line, price: string, header: Header, scale: number, warn: (text: string) => void) {
  const money = linePrices(price, header, line.quantity, scale)
  if (!money) return warn('enter the net line amount and tax. The price columns were unclear.')
  if (money.inferred) warn('confirm the net line amount against the unit rate.')
  if (money.tax === undefined) warn('check tax before accepting. No reliable tax value was found.')
  line.amount = money.amount
  if (money.tax !== undefined) line.tax = money.tax
}

export function readRow(text: string, kind: DocumentKind, find: Match, header: Header, warn: (text: string) => void) {
  const row = text.replace(/[|;]/g, ' ').replace(/\s+/g, ' ').trim()
  const data = extractQuantity(row, find, header)
  if (!data) {
    if (/\d/.test(row) && !/^(?:subtotal|sub total|s?gst|cgst|igst|gstin|tax|page|tel|phone|pan|hsn)\b/i.test(row)) {
      warn('match the material and quantity. Use exact names or codes, grams, kg or whole packaging units.')
    }
    return
  }
  const line: Line = { code: data.item.code, quantity: data.quantity }
  if (kind === 'indent') return line
  const price = kind === 'invoice' ? extractLot(data.tail, line, warn) : data.tail
  assignPrices(line, price, header, data.scale, warn)
  return line
}
