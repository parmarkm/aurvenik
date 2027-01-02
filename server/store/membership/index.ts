import { connectedChecks } from './connected'
import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { privacyNotice } from '../../../shared/customers'
import { DirectoryError } from '../../../shared/directory'
import { memberDiscountRequest } from '../../../shared/memberDiscount'
import { memberRequest, type MemberRequest } from '../../../shared/membership'
import type { StaffIdentity } from '../../../shared/staff'
import { sessionCurrent } from '../../operator'
import type { DiscountSource, EntitlementSource } from '../../ports/discounts'
import type { MemberDirectory, MemberLookup, ReviewCounterMember, ReviewMemberDiscount } from '../../ports/members'
import { write } from '../activity/context'
import { makeReceipt } from '../checkout'
import { readCompany } from '../company'
import { denied } from '../counterAccess'
import { reviewBasket } from '../counterBasket'
import { readMenu } from '../products'
import { readDirectory } from '../staffDirectoryRows'
import { digest, MemberChecks } from './checks'
import { discountReview } from './discount'
import { authorizeMemberPayment } from './payment'
export { createRequests } from './journal'
import { linkedChecks } from './evidence'

type Access = {
  input: MemberRequest | { action: 'discount'; basket: MemberRequest['basket'] }
  user: StaffIdentity
  clock: () => Date
}
type Location = Parameters<MemberDirectory>[0]
type Transaction = Parameters<Parameters<typeof write>[1]>[0]

function recordAccess<T>(
  db: PgliteDatabase, { input, user, clock }: Access, read: (tx: Transaction, location: Location) => Promise<T>,
) {
  return write(db, async tx => {
    const now = clock()
    const { accounts } = await readDirectory(tx)
    if (!accounts.some(row => row.active && row.username === user.username && row.role === user.role)) denied()
    const outletId = await reviewBasket(tx, input.basket, user.username, now)
    const company = await readCompany(tx)
    if (!outletId || !company) throw new DirectoryError('Set up the company and map this outlet before checking members.', 409)
    makeReceipt(input.basket, now, await readMenu(tx))
    const detail = input.action + ' · ' + privacyNotice.notice
    await tx.execute(sql`SELECT record_activity('Member access', ${detail}::text, ARRAY[]::text[], ${user.username}::text)`)
    if (!sessionCurrent()) denied()
    const result = await read(tx, { companyId: company.id, outletId })
    if (!sessionCurrent()) denied()
    return result
  })
}

function memberRead(db: PgliteDatabase, clock: () => Date, checks: Pick<MemberChecks, 'review'>, remote?: MemberLookup): ReviewCounterMember {
  const lookup = remote && connectedChecks(remote, clock)
  return async (request, user, session) => {
    const parsed = memberRequest.safeParse(request)
    if (!parsed.success) throw new DirectoryError('Check permission and enter one complete ID or verified mobile.', 400)
    if (!session || !sessionCurrent()) denied()
    const input = parsed.data
    const location = await recordAccess(db, { input, user, clock }, async (_, context) => context)
    if (!sessionCurrent()) denied()
    const scope = digest(user.username, user.role, session)
    return lookup ? lookup(input, location, scope) : checks.review(input, location, scope, clock().getTime())
  }
}

export function memberStore(db: PgliteDatabase, clock: () => Date, directory?: MemberDirectory): ReviewCounterMember {
  return memberRead(db, clock, new MemberChecks(directory))
}

export function memberServices(
  db: PgliteDatabase, clock: () => Date, members?: MemberDirectory, entitlements?: EntitlementSource, source?: DiscountSource,
  remote?: MemberLookup,
) {
  const checks = linkedChecks(remote ? undefined : members)
  const reviewMemberDiscount: ReviewMemberDiscount = async (request, user, session) => {
    const parsed = memberDiscountRequest.safeParse(request)
    if (!parsed.success) throw new DirectoryError('Check the order and member reference.', 400)
    if (!session || !sessionCurrent()) denied()
    const input = parsed.data
    const sessionScope = digest(user.username, user.role, session)
    const access: Access = { input: { action: 'discount', basket: input.basket }, clock, user }
    const response = await recordAccess(db, access, (tx, location) => discountReview(tx, {
      input, location, checks, sessionScope, clock, actor: user.username, entitlements, source,
    }))
    if (!sessionCurrent()) denied()
    return response
  }
  const prepareMember = authorizeMemberPayment({ checks, entitlements, source, clock })
  return { reviewCounterMember: memberRead(db, clock, checks, remote), reviewMemberDiscount, prepareMember }
}
