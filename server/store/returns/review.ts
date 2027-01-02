import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import type { ReturnRequest, ReturnReview, ReturnView } from '../../../shared/returns'
import { checkRetailApproval, checkRetailPayout, retailSource } from '../billing/returns'
import { tradingSchedule } from '../closingSettings'
import { kitchenState } from '../holdRows/progress'
import { denied, type Grant } from './access'
import { returnSteps } from './rows'

type Reader = Pick<PgliteDatabase, 'select' | 'selectDistinctOn'>

export function conflict(): never {
  throw new CompanyError('The return has changed. Check the receipt and refund status before continuing.', 409)
}

export async function inspect(tx: Reader, grant: Grant, receipt: number, now: Date) {
  const source = await retailSource(tx, now, receipt, grant.outlet)
  if (source.company !== grant.company) denied()
  const { approval, payout } = await returnSteps(tx, grant.company, receipt)
  for (const row of [approval, payout]) {
    if (!row) continue
    if (row.outlet !== grant.outlet || row.order !== source.orderId || row.issue !== source.issueId) conflict()
    if (!isDeepStrictEqual(row.creditIds, source.creditIds) || row.view.total !== source.view.total ||
        !isDeepStrictEqual(row.view.tender, source.view.tender)) conflict()
  }
  const view = payout?.view ?? approval?.view ?? source.view
  return { source, view, approval: approval?.id }
}

function validatePayout(view: ReturnView, now: Date, reference?: string) {
  if (!view.approval || view.payout || view.approval.at > now.toISOString()) conflict()
  const digital = view.tender.upi + view.tender.card > 0
  if (digital && !reference) throw new CompanyError('Enter the digital refund reference.', 400)
  if (!digital && reference) throw new CompanyError('A cash refund does not use a digital reference.', 400)
}

export async function prepare(tx: Reader, grant: Grant, request: ReturnRequest, now: Date) {
  const { source, view, approval } = await inspect(tx, grant, request.receipt, now)
  if (request.action === 'approve') {
    if (approval || view.payout) conflict()
    checkRetailApproval(source, request.reason)
  } else {
    validatePayout(view, now, request.reference)
    checkRetailPayout(source)
  }
  const kitchen = await kitchenState(tx, source.orderId)
  const { current } = await tradingSchedule(tx, now)
  const { orderId, issueId, creditIds, revision } = source
  const material = { grant, request, orderId, issueId, creditIds, revision, view, approval, current, kitchen }
  const proof = createHash('sha256').update(JSON.stringify(material)).digest('hex')
  const review: ReturnReview = { request, view, proof }
  return { review, source, approval }
}
