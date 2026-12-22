import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import {
  counterView, examples, posApprovalSchema, posDraftSchema, proposedPolicy, type PosDraft, type PosEntry,
} from '../../../shared/posBilling'
import type { PosBillingService } from '../../ports/billing'
import { write } from '../activity/context'
import { authorize, checkSession, type Access } from './access'
import { appendApproval, currentPos, repeatedApproval } from './posRows'
import { snapshot } from './review'
import { lockBilling, type Reader } from './rows'

export { activePolicy, createPosBilling } from './posRows'

const readOnly = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const
type Clock = () => Date

async function assess(tx: Reader, now: Date, draft: PosDraft, access: Access) {
  const context = await snapshot(tx, now)
  const last = await currentPos(tx)
  const policy = proposedPolicy(context, last, draft, access.actor)
  const samples = policy ? examples(context, policy, draft.id) : []
  // Preview time and the next serial are not part of an approved format.
  // Keep ordinary sales from invalidating another terminal's review.
  const facts = samples.map(row => [row.lines, row.fiscal])
  const source = [access, draft, context.today, context.outletId, policy && { ...policy, at: undefined }, facts]
  const proof = createHash('sha256').update(JSON.stringify(source)).digest('hex')
  const entry: PosEntry = {
    id: draft.id, companyId: draft.companyId, revision: draft.revision + 1,
    actor: access.actor, at: context.now, policy: policy && { ...policy, proof },
  }
  return { preview: { proof, samples }, entry }
}

function checked<T>(value: { success: true; data: T } | { success: false }) {
  if (!value.success) throw new CompanyError('Review the POS billing settings.', 400)
  return value.data
}

export function posBillingStore(db: PgliteDatabase, clock: Clock): Omit<PosBillingService, 'check'> {
  return {
    read: user => db.transaction(async tx => {
      await authorize(tx, user)
      const view = counterView(await snapshot(tx, clock()), await currentPos(tx))
      checkSession()
      return view
    }, readOnly),
    preview: (input, user) => db.transaction(async tx => {
      const access = await authorize(tx, user)
      const draft = checked(posDraftSchema.safeParse(input))
      const { preview } = await assess(tx, clock(), draft, access)
      checkSession()
      return preview
    }, readOnly),
    save: approvePos(db, clock),
  }
}

function approvePos(db: PgliteDatabase, clock: Clock): PosBillingService['save'] {
  return (input, user) => write(db, async tx => {
    const access = await authorize(tx, user)
    const approved = checked(posApprovalSchema.safeParse(input))
    await tx.execute(lockBilling)
    const prior = await repeatedApproval(tx, approved, access.actor)
    if (prior) {
      checkSession()
      return prior
    }
    const { proof, ...draft } = approved
    const { preview, entry } = await assess(tx, clock(), draft, access)
    if (preview.proof !== proof) throw new CompanyError('POS settings changed. Review the new preview.', 409)
    await appendApproval(tx, approved, entry)
    checkSession()
    return entry
  })
}
