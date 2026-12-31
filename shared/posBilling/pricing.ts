import { previewBilling, type BillingContext } from '../billing'
import type { CounterTotal, TotalQuery } from '../counterTotal'
import { CompanyError } from '../company'
import type { PosPolicy } from './schema'
import { checkPickupClassification, pickupLines } from './issue'

// Reuse the approved classification and Billing's full dated assessment.
// A draft has no paid receipt. Its sample serial and journal stay private.
export function previewCounterPrices(ctx: BillingContext, policy: PosPolicy, query: TotalQuery, lines: CounterTotal['lines']) {
  const order = {
    siteId: policy.config.siteId, market: 'retail', settlement: 'cash',
    channel: query.service === 'Dine in' ? 'dine-in' : 'takeaway',
    lines: pickupLines(ctx, policy, query.items).map((line, i) => ({ ...line, discount: lines[i].saving })),
  } as const
  const { document } = previewBilling(ctx, {
    id: query.operationId, companyId: policy.companyId, revision: ctx.counterSeries!.revision,
    change: { kind: 'issue', order },
  })
  if (!document) throw new CompanyError('Check POS billing.', 400)
  checkPickupClassification(policy, document)
  const priced = lines.map((line, i) => {
    const { base, tax, rule } = document.result.lines[i]
    const { treatment, gstBps, cessBps } = rule.rule
    return { ...line, gst: { base, tax, treatment, gstBps, cessBps } }
  })
  const { base, tax, rounding, payable } = document.totals
  const eligibleNet = priced.reduce((sum, line) => sum + (line.eligible ? line.gst.base : 0), 0)
  return { lines: priced, payable, gst: { base, eligibleNet, tax, rounding } }
}
