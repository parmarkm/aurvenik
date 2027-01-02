import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import { counterDraft, counterApproval, counterLookup, type PickupDraft } from '../../../shared/preorders/counter'
import type { StaffIdentity } from '../../../shared/staff'
import type { PickupService } from '../../ports/preorders'
import { write } from '../activity/context'
import { lockBooks } from '../books'
import { decidePreorderAction, deny } from '../preorders'
import { checkSession } from './access'
import { confirmHandover } from './handover'
import { bookedStatus, lookup } from './pickupStatus'
import { digest, preparePickup } from './pickupReview'
import { activePolicy } from './posRows'
import { post } from './post'
import { snapshot } from './review'
import { lockBilling, priorPickup, type Reader } from './rows'

function checked<T>(parsed: { success: true; data: T } | { success: false }): T {
  if (!parsed.success) throw new CompanyError('Check the booking, buyer permission and pickup fields.', 400)
  return parsed.data
}

async function grant(tx: Reader, draft: PickupDraft, user: StaffIdentity) {
  const authority = await decidePreorderAction(tx, user, draft.change.kind)
  if (!authority || draft.companyId !== authority.companyId || draft.outletId !== authority.outletId) deny()
  return authority
}

function stale(): never {
  throw new CompanyError('Pickup details changed. Reload the booking and review again.', 409)
}

async function read(tx: Reader, now: Date, user: StaffIdentity) {
  const authority = await decidePreorderAction(tx, user)
  if (!authority?.actions.length) deny()
  const ctx = await snapshot(tx, now)
  const site = ctx.tax.sites.find(row => row.id === authority.outletId)
  if (!site) deny()
  const pos = authority.actions.includes('book') && await activePolicy(tx)
  const items = pos && pos.config.siteId === site.id ? ctx.menu.products
    .filter(p => p.active && p.stockMode !== 'made-to-order' && pos.config.items.some(row => row.productId === p.id))
    .map(({ id, name, price }) => ({ id, name, price })) : []
  checkSession()
  return { ...authority, outlet: site.code + ' · ' + site.location, items }
}

function save(db: PgliteDatabase, clock: () => Date): PickupService['save'] {
  return (input, user) => write(db, async tx => {
    const { proof, ...draft } = checked(counterApproval.safeParse(input))
    const authority = await grant(tx, draft, user)
    await tx.execute(lockBilling)
    await lockBooks(tx)
    const ctx = await snapshot(tx, clock())
    const prior = await priorPickup(tx, draft.id)
    if (prior) {
      if (prior.proof !== proof || prior.entry.actor !== user.username || prior.entry.pickup?.request !== digest(draft)) stale()
      checkSession()
      return bookedStatus(ctx, prior.entry)
    }
    if (draft.revision !== authority.revision) stale()
    const current = await preparePickup(tx, ctx, draft, authority, user.username)
    if (proof !== current.preview.proof) stale()
    const entry = await post(tx, current.input, user.username, ctx, current.preview)
    checkSession()
    return bookedStatus({ ...ctx, entries: [...ctx.entries, entry] }, entry)
  })
}

export function pickupStore(db: PgliteDatabase, clock: () => Date): PickupService {
  return {
    read: user => db.transaction(tx => read(tx, clock(), user)),
    lookup: (input, user) => db.transaction(async tx => {
      const result = await lookup(tx, clock(), checked(counterLookup.safeParse(input)), user)
      checkSession()
      return result
    }),
    review: (input, user) => db.transaction(async tx => {
      const draft = checked(counterDraft.safeParse(input))
      const authority = await grant(tx, draft, user)
      if (draft.revision !== authority.revision) stale()
      const { result } = await preparePickup(tx, await snapshot(tx, clock()), draft, authority, user.username)
      checkSession()
      return result
    }),
    handover: (input, user) => write(db, tx => confirmHandover(tx, clock, input, user)),
    save: save(db, clock),
  }
}
