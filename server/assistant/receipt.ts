import type { Sale, SalesSummary } from '../../shared/contracts'

export class ReceiptLookupError extends Error {}

type ReceiptReference = number | 'latest'

const polite = /\b(?:show|give|find|display|get|open|print|reprint|please|me|us|what|was|is|the|my|today(?:'s)?)\b/g
const detail = /\b(?:for|of|details?|number|completed|committed|paid)\b/g

// Require one explicit identifier in a read-only phrase. Never let a model
// supply an ID or silently treat an unspecified receipt as the latest one.
export function receiptReference(prompt: string): ReceiptReference | undefined {
  const phrase = prompt.normalize('NFKC').toLowerCase().replaceAll('’', "'")
    .replace(/[?!.]+\s*$/, '').replace(polite, ' ').replace(detail, ' ')
    .replace(/\s+/g, ' ').trim()
  if (/^(?:last|latest) (?:receipt|order|bill|sale)$/.test(phrase)) return 'latest'
  const match = /^(?:receipt|order|bill|sale) *(?:# *)?(\d{1,10})$/.exec(phrase)
  if (!match) return undefined
  const number = Number(match[1])
  if (number > 0 && number <= 2147483647) return number
}

function latestReceipt(sales: Sale[]) {
  return sales.reduce<Sale | undefined>((latest, sale) =>
    !latest || sale.number > latest.number ? sale : latest, undefined)
}

export function receiptAnswer(summary: SalesSummary, reference: ReceiptReference) {
  const { day, count, total, sales } = summary
  const receipt = reference === 'latest'
    ? latestReceipt(sales)
    : sales.find(sale => sale.number === reference)
  if (!receipt) {
    const message = count === 0
      ? 'No sales have been completed today.'
      : 'That receipt is missing from today’s sales. Check the number and try again.'
    throw new ReceiptLookupError(message)
  }
  return { day, count, total, receipt }
}
