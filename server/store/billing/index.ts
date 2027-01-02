import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billApprovalSchema, billDraftSchema, type BillApproval, type BillDraft } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import type { StaffIdentity } from '../../../shared/staff'
import type { BillingService } from '../../ports/billing'
import { write } from '../activity/context'
import { lockBooks } from '../books'
import { authorize, checkSession } from './access'
import { post } from './post'
import { companyIdOf, register, review, type ReadDraftAllocations } from './review'
import { decidePreorderAction, deny } from '../preorders'
import { history, type Reader, lockBilling, readDocument, replay } from './rows'

export { createBilling } from './rows'

type Clock = () => Date
const readOnly = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const

export async function countOpenBookings(tx: Pick<Reader, 'select'>, company: string, site: string) {
  const rows = await history(tx, company)
  const closed = new Set(rows.flatMap(({ change }) =>
    change.kind === 'fulfil' || change.kind === 'cancel' ? [change.original] : []))
  return rows.filter(row => row.change.kind === 'preorder' && row.change.order.siteId === site && !closed.has(row.id)).length
}

async function permitted(tx: Reader, user: StaffIdentity, { change, companyId }: BillDraft) {
  if (change.kind !== 'preorder' && change.kind !== 'cancel' && change.kind !== 'fulfil') return
  const grant = await decidePreorderAction(tx, user, change.kind === 'preorder' ? 'book' : change.kind)
  if (!grant) return
  if (grant.companyId !== companyId) deny()
  const source = change.kind === 'preorder' ? change : (await history(tx, companyId)).find(row => row.id === change.original)?.change
  if (source?.kind !== 'preorder' || source.order.siteId !== grant.outletId) deny()
  return { policyRevision: grant.revision }
}

function preview(db: PgliteDatabase, clock: Clock, command: BillDraft, user: StaffIdentity, readDrafts?: ReadDraftAllocations) {
  return db.transaction(async tx => {
    const access = await authorize(tx, user)
    const parsed = billDraftSchema.safeParse(command)
    if (!parsed.success) throw new CompanyError('Check the billing fields and review again.', 400)
    const configured = await permitted(tx, user, parsed.data)
    const result = await review(tx, clock(), parsed.data, { ...access, ...configured }, readDrafts)
    checkSession()
    return result.preview
  }, readOnly)
}

function save(db: PgliteDatabase, clock: Clock, command: BillApproval, user: StaffIdentity, readDrafts?: ReadDraftAllocations) {
  return write(db, async tx => {
    const access = await authorize(tx, user)
    const parsed = billApprovalSchema.safeParse(command)
    if (!parsed.success) throw new CompanyError('Review the billing details before confirming.', 400)
    const configured = await permitted(tx, user, parsed.data)
    await tx.execute(lockBilling)
    await lockBooks(tx)
    const prior = await replay(tx, parsed.data, access.actor)
    if (prior) {
      checkSession()
      return prior
    }
    const { proof, ...draft } = parsed.data
    const result = await review(tx, clock(), draft, { ...access, ...configured }, readDrafts)
    if (result.preview.proof !== proof) throw new CompanyError('Billing changed. Review the current figures again.', 409)
    const entry = await post(tx, draft, access.actor, result.context, result.preview)
    checkSession()
    return entry
  })
}

type SettledCredits = (tx: Pick<Reader, 'select'>, company: string) => Promise<string[]>

export function billingStore(
  db: PgliteDatabase, clock: Clock, readDrafts?: ReadDraftAllocations, settledCredits?: SettledCredits,
): BillingService {
  return {
    read: (user, receipt) => db.transaction(async tx => {
      await authorize(tx, user)
      const view = await register(tx, clock(), receipt, readDrafts)
      if (settledCredits && view.rows.some(row => row.refund)) {
        const paid = new Set(await settledCredits(tx, view.companyId))
        view.rows = view.rows.map(row => row.refund && paid.has(row.id) ? { ...row, refund: 0 } : row)
      }
      checkSession()
      return view
    }, readOnly),
    preview: (input, user) => preview(db, clock, input, user, readDrafts),
    save: (input, user) => save(db, clock, input, user, readDrafts),
    document: (id, user) => write(db, async tx => {
      const { actor } = await authorize(tx, user)
      const document = await readDocument(tx, id, actor, await companyIdOf(tx))
      checkSession()
      return document
    }),
  }
}
