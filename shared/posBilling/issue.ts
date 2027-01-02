import { previewBilling, type BillDocument, type BillDraft, type BillLine, type BillingContext } from '../billing'
import { CompanyError } from '../company'
import type { FiscalReceipt, Sale, SaleLine } from '../contracts'
import type { PosPolicy } from './schema'

function classified(ctx: BillingContext, policy: PosPolicy, line: Pick<SaleLine, 'productId' | 'quantity'>): BillLine {
  const { productId, quantity } = line
  const item = policy.config.items.find(row => row.productId === productId)
  if (!item) throw new CompanyError('This item is outside the approved POS menu. Review POS billing.', 400)
  const rule = ctx.tax.rules.find(row => row.id === item.ruleId)?.rule
  if (!rule) throw new CompanyError('Review the approved POS tax rules.', 400)
  return {
    productId, quantity, activity: rule.activity, supply: rule.supply, discount: 0, inclusive: true,
    place: rule.supply === 'restaurant' ? 'performance' : 'handover', placeState: policy.gstin.slice(0, 2),
  }
}

function command(ctx: BillingContext, policy: PosPolicy, sale: Sale, id: string): BillDraft {
  return {
    id, companyId: policy.companyId, revision: ctx.counterSeries?.revision ?? ctx.entries.length,
    change: { kind: 'issue', order: {
      siteId: policy.config.siteId, market: 'retail', settlement: 'cash',
      channel: sale.service === 'Dine in' ? 'dine-in' : 'takeaway',
      ...(sale.number && { receipt: sale.number }),
      lines: sale.lines.map(line => ({ ...classified(ctx, policy, line), discount: line.discount ?? 0 })),
    } },
  }
}

function printLines(policy: PosPolicy, { result, order }: BillDocument): FiscalReceipt['lines'] {
  return result.lines.map((line, index) => {
    const productId = order.lines[index].productId
    const approved = policy.config.items.find(item => item.productId === productId)
    const { treatment, code, supply, gstBps, cessBps } = line.rule.rule
    if (approved?.ruleId !== line.rule.id || treatment === 'non-gst') {
      throw new CompanyError('The approved POS tax rule changed. Review POS billing.', 400)
    }
    return { productId, code, supply, treatment, gstBps, cessBps, base: line.base }
  })
}

function fiscalReceipt(policy: PosPolicy, doc: BillDocument): FiscalReceipt {
  const { kind, date, result: { site, registration }, totals: { base, tax }, legalName } = doc
  if ((kind !== 'invoice' && kind !== 'supply') || registration.id !== policy.registrationId ||
      policy.gstin !== registration.gstin || policy.legalName !== legalName) {
    throw new CompanyError('Review the POS supplier and registration before selling.', 400)
  }
  return {
    kind, date, number: doc.number, legalName, gstin: policy.gstin, stateCode: site.stateCode,
    location: site.code + ' · ' + site.location, base, tax, lines: printLines(policy, doc), ...doc.counter!,
  }
}

// Only server-created paid receipts and owner samples enter here. P08 still
// validates place, tax, period, journal and the exact amount taken.
export function automaticIssue(ctx: BillingContext, policy: PosPolicy, sale: Sale, id: string) {
  const draft = command(ctx, policy, sale, id)
  const context = { ...ctx, info: policy.info, receipt: sale }
  const proposal = previewBilling(context, draft)
  if (!proposal.document || proposal.document.totals.payable !== sale.total) {
    throw new CompanyError('Check automatic billing.', 400)
  }
  const { supplierAddress, fssai } = policy.config
  const counter = { supplierAddress, fssai, policyRevision: policy.revision }
  const document = { ...proposal.document, counter }
  const preview = { ...proposal, document, proof: policy.proof }
  return { draft, preview, fiscal: fiscalReceipt(policy, document) }
}

// A preview uses one unit at the current gross price. It never allocates a
// receipt or promises the next serial while other staff continue selling.
export function examples(ctx: BillingContext, policy: PosPolicy, id: string): Sale[] {
  return policy.config.items.map(({ productId }) => {
    const product = ctx.menu.products.find(row => row.id === productId && row.active)
    if (!product) throw new CompanyError('Review the POS menu.', 400)
    const { name, price } = product
    const sample: Sale = {
      number: 0, createdAt: ctx.now, service: 'Dine in', operationId: id, total: price,
      lines: [{ productId, name, price, quantity: 1 }], receiptInfo: policy.info,
    }
    const { fiscal } = automaticIssue(ctx, policy, sample, id)
    return { ...sample, fiscal: { ...fiscal, number: 'PREVIEW' } }
  })
}

// A reservation uses the approved classification without creating a sale or fiscal serial.
export function pickupLines(ctx: BillingContext, policy: PosPolicy, items: Pick<SaleLine, 'productId' | 'quantity'>[]) {
  return items.map(line => classified(ctx, policy, line))
}

export function checkPickupClassification(policy: PosPolicy, doc: BillDocument) {
  fiscalReceipt(policy, doc)
}
