import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { billApprovalSchema, billDraftSchema, type BillApproval, type BillDraft } from '../../../shared/billing'
import { CompanyError } from '../../../shared/company'
import type { StaffIdentity } from '../../../shared/staff'
import type { BillingService } from '../../ports/billing'
import { write } from '../activity/context'
import { lockBooks } from '../books'
import { authorize, checkSession } from './access'
import { post } from './post'
import { companyIdOf, register, review } from './review'
import { lockBilling, readDocument, replay } from './rows'

export { createBilling } from './rows'

type Clock = () => Date
const readOnly = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const

function preview(db: PgliteDatabase, clock: Clock, command: BillDraft, user: StaffIdentity) {
  return db.transaction(async tx => {
    const access = await authorize(tx, user)
    const parsed = billDraftSchema.safeParse(command)
    if (!parsed.success) throw new CompanyError('Check the billing fields and review again.', 400)
    const result = await review(tx, clock(), parsed.data, access)
    checkSession()
    return result.preview
  }, readOnly)
}

function save(db: PgliteDatabase, clock: Clock, command: BillApproval, user: StaffIdentity) {
  return write(db, async tx => {
    const access = await authorize(tx, user)
    const parsed = billApprovalSchema.safeParse(command)
    if (!parsed.success) throw new CompanyError('Review the billing details before confirming.', 400)
    await tx.execute(lockBilling)
    await lockBooks(tx)
    const prior = await replay(tx, parsed.data, access.actor)
    if (prior) {
      checkSession()
      return prior
    }
    const { proof, ...draft } = parsed.data
    const result = await review(tx, clock(), draft, access)
    if (result.preview.proof !== proof) throw new CompanyError('Billing changed. Review the current figures again.', 409)
    const entry = await post(tx, draft, access.actor, result.context, result.preview)
    checkSession()
    return entry
  })
}

export function billingStore(db: PgliteDatabase, clock: Clock): BillingService {
  return {
    read: (user, receipt) => db.transaction(async tx => {
      await authorize(tx, user)
      const view = await register(tx, clock(), receipt)
      checkSession()
      return view
    }, readOnly),
    preview: (input, user) => preview(db, clock, input, user),
    save: (input, user) => save(db, clock, input, user),
    document: (id, user) => write(db, async tx => {
      const { actor } = await authorize(tx, user)
      const document = await readDocument(tx, id, actor, await companyIdOf(tx))
      checkSession()
      return document
    }),
  }
}
