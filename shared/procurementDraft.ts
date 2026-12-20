import { billInputSchema } from './materialBills'
import type { DocumentDraft } from './purchaseDocument'
import { documentDate } from './purchaseDocumentFields'
import { purchaseLines, type PurchaseLine } from './purchaseLines'

type Terms = Pick<DocumentDraft, 'neededBy' | 'reference' | 'date' | 'validUntil' | 'notes'>
export type ProposedPurchase = { lines?: PurchaseLine[]; terms?: Terms }

function field(text: string, quote: boolean): [keyof Terms, string | undefined] | undefined {
  const note = /^notes? (.{1,400})$/i.exec(text)
  if (note) return ['notes', note[1]]
  if (!quote) {
    const needed = /^needed by (.+)$/i.exec(text)
    if (needed) return ['neededBy', documentDate(needed[1])]
    return
  }
  const ref = /^(?:reference|ref) (.+)$/i.exec(text)
  if (ref) return ['reference', billInputSchema.shape.invoiceNumber.safeParse(ref[1]).data]
  const date = /^(date|dated|valid until) (.+)$/i.exec(text)
  if (date) return [/^valid/i.test(date[1]) ? 'validUntil' : 'date', documentDate(date[2])]
}

function terms(parts: string[], quote: boolean) {
  const result: Terms = {}
  for (const part of parts) {
    const entry = field(part, quote)
    if (!entry || !entry[1] || entry[0] in result) return
    result[entry[0]] = entry[1]
  }
  return result
}

// Strip only explicit metadata. Unknown or duplicate fields never silently disappear.
export function purchaseDraft(text: string) {
  const [body, ...fields] = text.split(/(?: with |, )(?=(?:ref(?:erence)?|date[d]?|valid until|needed by|notes?) )/i)
  const quote = /^(?:new|record|add|create) quot/i.test(body)
  const values = terms(fields, quote)
  if (!values) return
  const proposal: ProposedPurchase = fields.length ? { terms: values } : {}
  const lines = /^(.*?) (?:for|with) (\d.*)$/i.exec(body)
  if (!lines) return { head: body, proposal }
  const indent = /indent$/i.test(lines[1])
  const result = purchaseLines(lines[2], indent ? 'indent' : 'priced')
  if (!result) return
  return { head: lines[1], proposal: { ...proposal, lines: result } }
}
