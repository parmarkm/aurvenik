import { z } from 'zod'
import { billInputSchema, billLineSchema } from './materialBills'
import { purchaseLines, resolvePurchaseLines, splitPurchaseLines, type PurchaseLine } from './purchaseLines'
import type { DocumentDraft } from './purchaseDocument'
import type { MaterialItem } from './materialCatalog'
import type { BillTarget } from './materialPrompt'

type Line = PurchaseLine & { lot?: string; expiry?: string }
export type InvoiceFields = { date: string; lines: Line[] }
export type SettlementFields = {
  reference: string; date: string; reason?: string; amount?: string; lot?: string; quantity?: string
}

function invoiceLine(text: string): Line | undefined {
  const parts = /^(.+?)(?: lot (\S{1,64}))?(?: expiry (\S+))?$/i.exec(text)
  if (!parts) return
  const lines = purchaseLines(parts[1])
  if (lines?.length !== 1 || !billLineSchema.shape.expiry.safeParse(parts[3]).success) return
  return { ...lines[0], lot: parts[2], expiry: parts[3] }
}

function invoiceFields(text: string): InvoiceFields | undefined {
  const match = /^(\S+) for (.+)$/i.exec(text)
  if (!match || !z.iso.date().safeParse(match[1]).success) return
  const rows = splitPurchaseLines(match[2])
  if (rows.length > 100) return
  const lines: Line[] = []
  for (const row of rows) {
    const line = invoiceLine(row)
    if (!line) return
    lines.push(line)
  }
  return { date: match[1], lines }
}

export function invoiceDocument(target: BillTarget, items: MaterialItem[]): DocumentDraft | undefined {
  const { invoice, supplier, invoiceNumber: reference } = target
  if (!invoice) return
  const lines: DocumentDraft['lines'] = []
  for (const entry of invoice.lines) {
    const [resolved] = resolvePurchaseLines([entry], items) ?? []
    if (!resolved) return
    lines.push({ ...resolved, lot: entry.lot, expiry: entry.expiry })
  }
  if (!billInputSchema.shape.lines.safeParse(lines).success) return
  return { supplier, reference, date: invoice.date, lines, warnings: [] }
}

function settlementFields(text: string, action: BillTarget['action']): SettlementFields | undefined {
  const match = /^(.+?) on (\S+) reference (\S{1,64})(?: because (.{1,200}))?$/i.exec(text)
  if (!match || !z.iso.date().safeParse(match[2]).success) return
  const [, value, date, reference, reason] = match
  if (!billInputSchema.shape.invoiceNumber.safeParse(reference).success) return
  if (action === 'return') {
    const lot = /^lot (\S{1,64}) quantity ([1-9]\d{0,8})$/i.exec(value)
    if (lot && reason) return { lot: lot[1], quantity: lot[2], date, reference, reason }
  } else if (action === 'payment' || (action === 'credit' && reason)) {
    const amount = /^amount ₹?(\d{1,13}(?:\.\d{1,2})?)$/i.exec(value)?.[1]
    if (amount && Number(amount) > 0) return { amount, date, reference, reason }
  }
}

// A malformed detail must not become part of a supplier name or bill number.
export function detailedBill(text: string, parse: (value: string) => BillTarget | undefined) {
  if (/(?:;|\band (?:then|sell|pay|confirm|record|post|delete|return|issue|receive)\b)/i.test(text)) return
  const index = text.search(/ (?:dated|amount|lot) /i)
  if (index < 0) return parse(text)
  const target = parse(text.slice(0, index))
  if (!target?.invoiceNumber) return
  const details = text.slice(index + 1)
  if (target.action === 'new' && /^dated /i.test(details)) {
    const invoice = invoiceFields(details.slice(6))
    if (invoice) return { ...target, invoice }
  }
  const settlement = settlementFields(details, target.action)
  if (settlement) return { ...target, settlement }
}
