import { decimal, numericText } from './purchaseDocumentFields'

type Column = 'amount' | 'rate' | 'tax' | 'total'
type Values = Partial<Record<Column, string>>

function category(name: string): Column | undefined {
  if (/^(?:net|amount|amt|taxable|value)$/i.test(name)) return 'amount'
  if (/^(?:gst|tax)$/i.test(name)) return 'tax'
  if (/^(?:rate|price|@)$/i.test(name)) return 'rate'
  if (/^(?:total|gross)$/i.test(name)) return 'total'
}

function split(line: string) {
  return numericText(line)
    .replace(/^\s*(?:@|×|x)\s*([\d,.]+)\s*=\s*(?=\d)/i, 'rate $1 amount ')
    .replace(/\s*\+\s*(?=(?:gst|tax)\b)/i, ' ')
    .replace(/\b(?:net|taxable|gst|tax|total|gross) (?:amount|amt|value)\b/gi, text => text.split(' ')[0])
    .replace(/@/g, ' @ ').split(/[\s:=|;]+/).filter(Boolean)
}

export function tableHeader(line: string) {
  if (!/\b(?:qty|quantity)\b/i.test(line) || /\d/.test(line)) return
  const rateTax = /\b(?:gst|tax)\s*\(?%/i.test(line)
  const columns = split(line.replace(/\(?%\)?/g, '')).map(category).filter(column => column !== undefined)
  const unit = /\b(?:qty|quantity)\b\s*[(\[]?\s*(kg|g|units?|pcs|nos)\b/i.exec(line)?.[1]
  return { columns, rateTax, unit, hsn: /\bhsn\b/i.test(line) }
}

function labeledValues(tokens: string[]) {
  const fields: Values = {}
  for (let i = 0; i < tokens.length; i++) {
    const column = category(tokens[i]) ?? (i === 0 ? 'amount' : undefined)
    if (!column || fields[column] !== undefined) return
    const value = category(tokens[i]) ? tokens[++i] : tokens[i]
    if (!value || !/^[\d,.]+%?$/.test(value)) return
    fields[column] = value
  }
  return fields
}

type Header = ReturnType<typeof tableHeader>
function priceValues(text: string, header: Header) {
  const columns = header?.columns ?? []
  const tokens = split(text)
  if (!tokens.length) return
  if (tokens.some(category)) return labeledValues(tokens)
  if (tokens.length === columns.length && new Set(columns).size === tokens.length) {
    const fields = Object.fromEntries(columns.map((key, i) => [key, tokens[i]])) as Values
    if (fields.tax && header?.rateTax && !fields.tax.endsWith('%')) fields.tax += '%'
    return fields
  }
  if (columns.length) return
  if (tokens.length === 1) return { amount: tokens[0] }
  if (tokens.length === 2) return { rate: tokens[0], amount: tokens[1] }
}

function paise(text?: string) {
  if (!text) return
  const value = decimal(text, 2)
  if (value !== undefined && value <= 1_000_000_000_000) return value
}

function exactShare(value: number, multiple: number, divisor: number) {
  const product = BigInt(value) * BigInt(multiple)
  if (product % BigInt(divisor)) return
  const result = Number(product / BigInt(divisor))
  if (result <= 1_000_000_000_000) return result
}

function taxValue(text: string | undefined, net: number) {
  if (!text?.endsWith('%')) return paise(text)
  const percent = paise(text.slice(0, -1))
  if (percent !== undefined && percent <= 10_000) return exactShare(net, percent, 10_000)
}

export function linePrices(text: string, header: Header, quantity: number, scale: number) {
  const values = priceValues(text, header)
  if (!values) return
  const rate = paise(values.rate)
  const extended = rate && exactShare(rate, quantity, scale)
  const amount = values.amount ? paise(values.amount) : extended
  if (!amount || (values.rate && extended !== amount)) return
  const tax = taxValue(values.tax, amount)
  const total = paise(values.total)
  if (values.total && total !== amount + (tax ?? 0)) return
  return {
    amount, tax,
    inferred: !values.amount || (!header?.columns.length && split(text).length === 1),
  }
}
