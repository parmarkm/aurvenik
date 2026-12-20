import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError, type DirectoryAccount, type DirectoryInput } from '../../shared/directory'
import { bindWriteCheck } from './activity/context'
import { currentApproval } from '../operator'
import { readStaffScope } from './workforce'
import { readDirectory } from './staffDirectoryRows'
import { findShortage } from './shortageRows'

type Reader = Pick<PgliteDatabase, 'select'>

export async function checkAccountLink(tx: Reader, input: DirectoryInput, existing?: DirectoryAccount) {
  if (!existing) return
  const scope = await readStaffScope(tx, existing)
  if (scope && input.role === 'admin') {
    throw new DirectoryError('Keep Owner accounts separate from linked employee accounts.', 409)
  }
  if (scope?.blocked && input.active) throw new DirectoryError('Restore this employee before enabling their login.', 409)
}

// A duty may have been withdrawn while a stock request waited for the database.
// Recheck after entering the same transaction as the stock change and its audit.
async function checkApproval(tx: Reader) {
  const approval = currentApproval()
  if (!approval) return
  const { user, duty, current, number } = approval
  const { accounts } = await readDirectory(tx)
  const actor = accounts.find(row => row.username === user.username && row.active && row.role === user.role)
  if (!actor || !current()) throw new DirectoryError('Your account changed. Sign in and review again.', 403)
  // Settlements and employee changes also enforce their own role rules.
  if (actor.role === 'admin' || duty === 'settlement' || duty === 'employee') return
  const scope = await readStaffScope(tx, actor)
  if (duty === 'shortage') {
    const report = number && await findShortage(tx, number)
    if (!report || !scope?.review.includes(report.location)) throw new DirectoryError('This shortage is unavailable.', 403)
  } else if (scope && !scope[duty]) throw new DirectoryError('Your account is not assigned to this duty.', 403)
}

export function bindApproval(db: PgliteDatabase) {
  bindWriteCheck(db, checkApproval)
}
