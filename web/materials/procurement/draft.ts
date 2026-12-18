import { materialAmount } from '../../../shared/materials'
import { procurementConflict, procurementSchema } from '../../../shared/procurement'
import { blankLine, parseLine, scaled, selected, type Line } from '../bills/billDraft'
import type { PurchaseDraft } from '../purchasing'
import { linked, type Data, type Document, type Kind } from './model'

export type Draft = Omit<PurchaseDraft, 'lines'> & { lines: Line[]; locked: boolean }
type Source = NonNullable<PurchaseDraft['lines']>[number]

function lineDraft({ code, quantity, amount, tax }: Source) {
  return {
    ...blankLine(code), quantity: quantity > 0 ? String(quantity) : '',
    amount: amount && amount > 0 ? (amount / 100).toFixed(2) : '',
    tax: tax === undefined ? '' : (tax / 100).toFixed(2),
  }
}

export function sourceDraft(action: Kind, source: Document, today: string, data: Data): PurchaseDraft {
  if (source.action === 'order') return { action }
  const indent = source.action === 'indent' ? source : linked(data, source.indentId)
  const neededBy = indent?.action === 'indent' && indent.neededBy && indent.neededBy >= today ? indent.neededBy : undefined
  return {
    action, indentId: indent?.operationId, neededBy,
    ...(source.action === 'quote' && { quoteId: source.operationId, supplier: source.supplier }),
  }
}

export function start(draft: PurchaseDraft, data: Data, today: string): Draft {
  const source = linked(data, draft.quoteId ?? draft.indentId)
  const terms = draft.lines?.length ? draft.lines : source?.lines
  const parent = source && sourceDraft(draft.action, source, today, data)
  return {
    date: today, ...parent, ...draft, locked: !!source,
    lines: terms?.map(lineDraft) ?? [blankLine()],
  }
}

function materialLine(data: Data, action: Kind, line: Line, n: number) {
  const item = selected(data.book.items, line.material)
  if (!item) return 'Line ' + n + ' needs a unique material name, code or GTIN.'
  if (action === 'indent') {
    const digits = item.kind === 'ingredient' && line.unit === 'kg' ? 3 : 0
    const quantity = materialAmount.safeParse(scaled(line.quantity, digits)).data
    if (!quantity) return 'Check quantity on line ' + n + '. Use whole grams or units.'
    return { code: item.code, quantity }
  }
  return parseLine(line, item) ?? 'Check line ' + n + '. Use whole grams or units and a positive price with up to two decimals.'
}

function terms(draft: Draft) {
  const { action, supplier, indentId, quoteId, reference, date, validUntil, neededBy } = draft
  const deadline = neededBy ? { neededBy } : {}
  if (action === 'indent') return deadline
  const origin = { supplier, ...(indentId && { indentId }) }
  if (action === 'quote') return { ...origin, reference, date, ...(validUntil && { validUntil }) }
  return { ...origin, ...deadline, ...(quoteId && { quoteId }) }
}

export function review(draft: Draft, data: Data, operationId: string, today: string) {
  const lines = []
  const { action, notes } = draft
  for (const [index, line] of draft.lines.entries()) {
    const result = materialLine(data, action, line, index + 1)
    if (typeof result === 'string') return result
    lines.push(result)
  }
  const input = { operationId, action, lines, ...terms(draft), ...(notes?.trim() && { notes }) }
  const parsed = procurementSchema.safeParse(input)
  if (!parsed.success) {
    const error = parsed.error.issues[0]
    if (error.path[0] === 'lines') return 'Use one line per material and up to 100 lines.'
    return 'Check ' + String(error.path[0]) + '. ' + error.message
  }
  if (parsed.data.action === 'supplier' || parsed.data.action === 'close') return 'Choose a purchase document.'
  return procurementConflict(parsed.data, data.records, data.book.bills, today) ?? parsed.data
}
