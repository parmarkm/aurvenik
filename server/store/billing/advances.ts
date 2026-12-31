import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { advanceApproval, advanceDraft, type AdvanceDraft, type AdvanceView } from '../../../shared/advances'
import { advanceEstimate, billingPolicy, type BillingContext } from '../../../shared/billing'
import { advanceJournal } from '../../../shared/billingJournal'
import { CompanyError } from '../../../shared/company'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import type { AdvanceService } from '../../ports/billing'
import { write } from '../activity/context'
import { appendBillingJournal, lockBooks } from '../books'
import { decidePreorderAction } from '../preorders'
import { readDirectory } from '../staffDirectoryRows'
import { addAdvance, advanceHistory, bookingAdvance, repeatAdvance } from './advanceRows'
import { snapshot } from './review'
import { lockBilling, type Reader } from './rows'

type Clock = () => Date
type Access = { actor: string; directory: number; outlet?: string; policyRevision?: number }
const readOnly = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const

function denied(): never {
  throw Object.assign(new Error('Sign in with counter access to review advances.'), { statusCode: 403 })
}

function verify() {
  if (!sessionCurrent()) denied()
}

async function authorize(tx: Reader, { username, role }: StaffIdentity): Promise<Access> {
  verify()
  const grant = await decidePreorderAction(tx, { username, role }, 'advance')
  if (grant) return { actor: username, directory: grant.directoryRevision, outlet: grant.outletId, policyRevision: grant.revision }
  const acting = currentOperator()
  if (!username.trim() || (acting !== undefined && acting !== username) || !hasStaffPermission(role, 'counter')) denied()
  const { accounts, revision } = await readDirectory(tx)
  if (revision && !accounts.some(account => account.username === username && account.active && account.role === role)) denied()
  return { actor: username, directory: revision }
}

function scoped(ctx: BillingContext, access: Access) {
  if (!access.outlet) return ctx
  return { ...ctx, entries: ctx.entries.filter(({ change }) => change.kind !== 'preorder' || change.order.siteId === access.outlet) }
}

function chooseBookings({ entries }: BillingContext, receipts: AdvanceView['receipts']) {
  const received = new Map<string, number>()
  for (const row of receipts) received.set(row.booking, (received.get(row.booking) ?? 0) + row.amount)
  const closed = new Map(entries.flatMap(({ change }) => change.kind === 'fulfil' || change.kind === 'cancel'
    ? [[change.original, change.kind] as const] : []))
  return entries.flatMap(({ id, revision, change, terms }): AdvanceView['bookings'] => {
    if (change.kind !== 'preorder' || !terms || terms.advance === 'none') return []
    const paid = received.get(id) ?? 0
    const state = closed.get(id)
    if (state && !paid) return []
    return [{
      id, revision, readyAt: change.readyAt, timing: terms.advance, received: paid,
      status: state === 'fulfil' ? 'applied' : state === 'cancel' ? 'refund-due' : 'open',
    }]
  })
}

function companyOf(ctx: BillingContext) {
  if (!ctx.books.company) throw new CompanyError('Set up the legal company before recording advances.', 400)
  return ctx.books.company.id
}

async function assess(tx: Reader, ctx: BillingContext, draft: AdvanceDraft, access: Access) {
  const company = companyOf(ctx)
  const policy = billingPolicy(ctx.entries)
  const booking = ctx.entries.find(row => row.id === draft.booking)
  if (!policy || !booking) throw new CompanyError('Choose an open pre-order with approved advance terms.', 400)
  const total = advanceEstimate(ctx, draft.booking)
  const received = await bookingAdvance(tx, company, draft.booking)
  const remaining = total - received - draft.amount
  if (remaining < 0) throw new CompanyError('The advance exceeds the remaining booking estimate.', 400)
  const journal = advanceJournal(ctx.books, policy.mapping, ctx.today, booking.revision, draft)
  const proof = createHash('sha256').update(JSON.stringify({
    access, company, draft, bookRevision: ctx.books.revision, date: ctx.today, total, received, journal,
  })).digest('hex')
  const preview = { draft, proof, revision: booking.revision, total, received, remaining }
  return { preview, journal, company }
}

async function checkedReview(tx: Reader, ctx: BillingContext, draft: AdvanceDraft, access: Access) {
  try { return await assess(tx, ctx, draft, access) } catch (error) {
    if (error instanceof RangeError) throw new CompanyError(error.message, 400)
    throw error
  }
}

function saveAdvance(db: PgliteDatabase, clock: Clock): AdvanceService['save'] {
  return (input, user) => write(db, async tx => {
    const access = await authorize(tx, user)
    await tx.execute(lockBilling)
    await lockBooks(tx)
    const ctx = scoped(await snapshot(tx, clock()), access)
    const approval = advanceApproval.parse(input)
    const companyId = companyOf(ctx)
    if (access.outlet && !ctx.entries.some(row => row.id === approval.booking && row.change.kind === 'preorder')) denied()
    const prior = await repeatAdvance(tx, approval, companyId, access.actor)
    if (prior) { verify(); return prior }
    const { proof, ...draft } = approval
    const { preview, journal } = await checkedReview(tx, ctx, draft, access)
    if (proof !== preview.proof) throw new CompanyError('The advance review changed. Review the latest figures before confirming.', 409)
    await appendBillingJournal(tx, { id: draft.id, companyId, revision: ctx.books.revision, change: journal }, access.actor, ctx.now)
    const saved = await addAdvance(tx, companyId, approval, { ...draft, revision: preview.revision, at: ctx.now, actor: access.actor })
    verify()
    return saved
  })
}

export function advanceStore(db: PgliteDatabase, clock: Clock, readRefunded?: (tx: Reader, company: string) => Promise<string[]>): AdvanceService {
  return {
    read: user => db.transaction(async tx => {
      const access = await authorize(tx, user)
      const ctx = scoped(await snapshot(tx, clock()), access)
      const company = companyOf(ctx)
      const ids = new Set(ctx.entries.filter(row => row.change.kind === 'preorder').map(row => row.id))
      const receipts = (await advanceHistory(tx, company)).filter(row => ids.has(row.booking))
      const refunded = (await readRefunded?.(tx, company))?.filter(id => receipts.some(row => row.id === id))
      verify()
      return { receipts, bookings: chooseBookings(ctx, receipts), ...(refunded?.length && { refunded }) }
    }, readOnly),
    preview: (input, user) => db.transaction(async tx => {
      const access = await authorize(tx, user)
      const { preview } = await checkedReview(tx, scoped(await snapshot(tx, clock()), access), advanceDraft.parse(input), access)
      verify()
      return preview
    }, readOnly),
    save: saveAdvance(db, clock),
  }
}
