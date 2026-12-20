import type { AssessedLine, TaxDocument } from './types'

const transport = 'E-way bill · Verify movement, consignment value, route, exemptions and applicable state rules before dispatch.'

export function movementEvidence() {
  return [
    'Stock movement · Same GSTIN. Retain dispatch, receipt and batch evidence. Review delivery challan requirements.',
    transport,
    'E-invoice · No supply invoice proposed for this ordinary movement. Review any change of facts.',
  ]
}

function documentTypes(lines: AssessedLine[]) {
  const treatments = new Set(lines.map(line => line.rule.rule.treatment))
  const checks: string[] = []
  if (treatments.has('taxable')) checks.push('Tax invoice · Verify numbering, parties, place, classification, value and components.')
  if (treatments.has('nil') || treatments.has('exempt')) checks.push('Bill of supply · Retain nil-rate or exemption evidence.')
  if (treatments.has('non-gst')) checks.push('Non-GST · Review applicable commercial documents and separate disclosures.')
  if (checks.length > 1) checks.push('Different treatments · Review separate documents or eligibility for a combined document.')
  if (lines.some(line => line.rule.rule.reverse)) {
    checks.push('Reverse charge · Verify recipient liability, invoice declaration and any self-invoice or payment voucher duties.')
  }
  return checks
}

export function documentEvidence(doc: TaxDocument, lines: AssessedLine[]) {
  const checks = documentTypes(lines)
  if (doc.flow === 'purchase') {
    checks.push('Supplier evidence · Match invoice and receipt lines. Check ITC eligibility separately. No credit is claimed.')
  }
  if (doc.flow === 'transfer') {
    checks.push('Distinct GSTINs · Retain the valuation, supply assessment and both stock records even without payment.')
  }
  checks.push('E-invoice · Review turnover, registration, transaction type, date, exclusions and IRN obligations before issue.')
  const goodsMove = doc.lines.some(line => line.place === 'delivery')
  checks.push(goodsMove ? transport : 'E-way bill · No goods movement declared. Recheck before any dispatch.')
  return checks
}
