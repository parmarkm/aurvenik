import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { privacyNotice } from '../../../shared/customers'
import { DirectoryError } from '../../../shared/directory'
import { memberRequest, type MemberRequest } from '../../../shared/membership'
import type { StaffIdentity } from '../../../shared/staff'
import { sessionCurrent } from '../../operator'
import type { MemberDirectory, ReviewCounterMember } from '../../ports/members'
import { write } from '../activity/context'
import { makeReceipt } from '../checkout'
import { readCompany } from '../company'
import { denied } from '../counterAccess'
import { reviewBasket } from '../counterBasket'
import { readMenu } from '../products'
import { readDirectory } from '../staffDirectoryRows'
import { digest, MemberChecks } from './checks'

type Access = { input: MemberRequest; user: StaffIdentity; clock: () => Date }

function recordAccess(db: PgliteDatabase, { input, user, clock }: Access) {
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
    return { companyId: company.id, outletId }
  })
}

export function memberStore(db: PgliteDatabase, clock: () => Date, directory?: MemberDirectory): ReviewCounterMember {
  const checks = new MemberChecks(directory)
  return async (request, user, session) => {
    const parsed = memberRequest.safeParse(request)
    if (!parsed.success) throw new DirectoryError('Check permission and enter one complete ID or verified mobile.', 400)
    if (!session || !sessionCurrent()) denied()
    const input = parsed.data
    const location = await recordAccess(db, { input, user, clock })
    if (!sessionCurrent()) denied()
    return checks.review(input, location, digest(user.username, user.role, session), clock().getTime())
  }
}
