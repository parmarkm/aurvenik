import { billInputSchema, billLineSchema, type BillInput } from '../../../shared/materialBills'
import { findMaterial, type MaterialItem } from '../../../shared/materialCatalog'
import type { InvoiceTarget as Target } from '../purchasing'
import { money } from '../../format'

export type { InvoiceTarget as Target } from '../purchasing'

export function invoiceDay(now: number) {
  return new Date(now + 330 * 60_000).toISOString().slice(0, 10)
}

export function blankLine(material = '') {
  return { material, quantity: '', unit: 'g', packSize: '', amount: '', tax: '', lot: '', expiry: '' }
}

export type Line = ReturnType<typeof blankLine>
export type Draft = Omit<BillInput, 'operationId' | 'lines'> & { lines: Line[] }

export function startDraft(today: string, target?: Target): Draft {
  return {
    supplier: target?.supplier ?? '', invoiceNumber: target?.invoiceNumber ?? '',
    invoiceDate: today, lines: [blankLine(target?.item)],
  }
}

export function restoredDraft({ supplier, invoiceNumber, invoiceDate, lines, orderId }: BillInput): Draft {
  return {
    supplier, invoiceNumber, invoiceDate, ...(orderId && { orderId }),
    lines: lines.map(line => ({
      ...blankLine(line.code), lot: line.lot ?? '', expiry: line.expiry ?? '',
      amount: (line.amount / 100).toFixed(2), tax: (line.tax / 100).toFixed(2), quantity: String(line.quantity),
    })),
  }
}

export function selected(items: MaterialItem[], text: string) {
  if (!text.trim()) return
  const ingredient = findMaterial(items, 'ingredient', text)
  const packaging = findMaterial(items, 'packaging', text)
  if (ingredient && packaging) return
  return ingredient ?? packaging
}

// Parse decimal text directly to whole paise or grams. A fractional gram needs review.
export function scaled(text: string, digits: number) {
  const value = text.trim()
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(value)) return NaN
  const [whole, fraction = ''] = value.split('.')
  if (fraction.length > digits) return NaN
  return Number(whole + fraction.padEnd(digits, '0'))
}

export function lineUnit(line: Line, item?: MaterialItem) {
  return line.unit === 'packs' ? line.unit : item?.kind === 'packaging' ? 'units' : line.unit
}

function baseQuantity(line: Line, item: MaterialItem) {
  const unit = lineUnit(line, item)
  if (unit === 'packs') return scaled(line.quantity, 0) * scaled(line.packSize, 0)
  return scaled(line.quantity, unit === 'kg' ? 3 : 0)
}

export function parseLine(line: Line, item?: MaterialItem) {
  if (!item) return
  return billLineSchema.safeParse({
    code: item.code, quantity: baseQuantity(line, item), amount: scaled(line.amount, 2),
    tax: line.tax.trim() ? scaled(line.tax, 2) : 0,
    ...(line.lot.trim() && { lot: line.lot }), ...(line.expiry && { expiry: line.expiry }),
  }).data
}

export function rate(line: { quantity: number; amount: number }, kind: MaterialItem['kind']) {
  const weight = kind === 'ingredient'
  const price = line.amount * (weight ? 1000 : 1) / line.quantity
  return (price < 1 ? '< ₹0.01' : money(price)) + (weight ? ' / kg' : ' / unit')
}

export function review(draft: Draft, items: MaterialItem[], operationId: string) {
  const lines: BillInput['lines'] = []
  for (const [index, line] of draft.lines.entries()) {
    const item = selected(items, line.material)
    const entry = parseLine(line, item)
    const number = index + 1
    if (!item) return 'Line ' + number + ' needs a unique material name, code or GTIN. Add missing items in Inventory management.'
    if (!entry) return 'Check line ' + number + '. Use whole grams or units, a positive amount and up to two decimal places for ₹.'
    lines.push(entry)
  }
  const result = billInputSchema.safeParse({ ...draft, lines, operationId })
  if (result.success) return result.data
  if (result.error.issues[0].path[0] === 'lines') return 'Combine entries for the same material and lot into one line.'
  return 'Check the supplier name, invoice number and invoice date.'
}
