import type { Sale, SalesSummary } from '../../shared/contracts'

export class ReceiptLookupError extends Error {}

type ReceiptReference = { target: number | 'latest'; invoice: boolean }

const polite = /\b(?:show|give|find|display|get|open|print|reprint|please|me|us|what|was|is|the|my|today(?:'s)?)\b/g
const detail = /\b(?:for|of|details?|number|completed|committed|paid)\b/g

// Derive both the target and the document format from the cashier's words.
// The model cannot supply a number, change formats or trigger a print.
export function receiptReference(prompt: string): ReceiptReference | undefined {
  const phrase = prompt.normalize('NFKC').toLowerCase().replaceAll('’', "'")
    .replace(/[?!.]+\s*$/, '').replace(polite, ' ').replace(detail, ' ')
    .replace(/\s+/g, ' ').trim().replace(/\ba4 invoice\b/, 'invoice')
  const latest = /^(?:last|latest) (receipt|invoice|order|bill|sale)$/.exec(phrase)
  if (latest) return { target: 'latest', invoice: latest[1] === 'invoice' }
  const match = /^(receipt|invoice|order|bill|sale) *(?:# *)?(\d{1,10})$/.exec(phrase)
  if (!match) return undefined
  const target = Number(match[2])
  if (target > 0 && target <= 2147483647) return { target, invoice: match[1] === 'invoice' }
}

function latestReceipt(sales: Sale[]) {
  return sales.reduce<Sale | undefined>((latest, sale) =>
    !latest || sale.number > latest.number ? sale : latest, undefined)
}

export function receiptAnswer(summary: SalesSummary, { target, invoice }: ReceiptReference) {
  const { day, count, total, sales } = summary
  const receipt = target === 'latest'
    ? latestReceipt(sales)
    : sales.find(sale => sale.number === target)
  if (!receipt) {
    const document = invoice ? 'invoice' : 'receipt'
    const message = count === 0
      ? 'No sales have been completed today.'
      : 'That ' + document + ' is missing from today’s sales. Check the number and try again.'
    throw new ReceiptLookupError(message)
  }
  const answer = { day, count, total, receipt }
  return invoice ? { ...answer, invoice: true as const } : answer
}
