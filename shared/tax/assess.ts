import { documentTotals, lineAmounts } from '../../modules/tax/index'
import { CompanyError } from '../company'
import { documentSchema } from './document'
import { parties } from './parties'
import { supplyPlace } from './place'
import { documentEvidence, movementEvidence } from './requirements'
import { findRule } from './rules'
import type { AssessedLine, TaxBook, TaxComponents, TaxDocument, TaxLine, TaxResult } from './types'

export { checkInputSchema, documentSchema } from './document'

const components: (keyof TaxComponents)[] = ['cgst', 'sgst', 'utgst', 'igst', 'cess']

function compareInvoice(line: TaxLine, expected: TaxComponents, reverse: boolean) {
  if (!line.actual) throw new CompanyError('Enter all supplier tax components, including zero amounts.', 400)
  for (const part of components) {
    const charged = reverse ? 0 : expected[part]
    if (line.actual[part] !== charged) {
      throw new CompanyError('Supplier ' + part.toUpperCase() + ' differs from the reviewed calculation.', 400)
    }
  }
}

function assessLine(book: TaxBook, doc: TaxDocument, line: TaxLine): AssessedLine {
  const place = supplyPlace(doc, line)
  const rule = findRule(book, doc, line)
  const { gstBps, cessBps, reverse } = rule.rule
  const { amount, discount, inclusive } = line
  if (reverse && doc.buyer !== 'registered') throw new CompanyError('Review the recipient registration for reverse charge.', 400)
  if (doc.flow !== 'purchase' && line.actual) throw new CompanyError('Enter supplier tax components on purchases only.', 400)
  const result = lineAmounts({ amount, discount, inclusive, gstBps, cessBps, reverse, levy: place.levy })
  if (doc.flow === 'purchase') compareInvoice(line, result.tax, reverse)
  return { rule, ...place, ...result }
}

function checkedLine(book: TaxBook, doc: TaxDocument, line: TaxLine, index: number) {
  try {
    return assessLine(book, doc, line)
  } catch (error) {
    if (!(error instanceof CompanyError || error instanceof RangeError)) throw error
    throw new CompanyError('Line ' + (index + 1) + ' · ' + error.message, 400)
  }
}

function totals(lines: AssessedLine[], roundRupee: boolean) {
  try {
    return documentTotals(lines, roundRupee)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    throw new CompanyError(error.message, 400)
  }
}

// Recompute from the submitted facts and the reviewed book. Never accept
// client totals, resolved rules, evidence lists or a claimed movement status.
export function assess(book: TaxBook, document: TaxDocument): TaxResult {
  const parsed = documentSchema.safeParse(document)
  if (!parsed.success) throw new CompanyError('Check the date, site, reference, supply facts and line values.', 400)
  const doc = parsed.data
  const partiesAtDate = parties(book, doc)
  const facts = { ...partiesAtDate, supplierState: doc.supplierState }
  if (facts.movement) return { ...facts, lines: [], requirements: movementEvidence() }
  const lines = doc.lines.map((line, index) => checkedLine(book, doc, line, index))
  return { ...facts, lines, totals: totals(lines, doc.roundRupee), requirements: documentEvidence(doc, lines) }
}
