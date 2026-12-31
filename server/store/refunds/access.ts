import { DirectoryError } from '../../../shared/directory'
import { refundAccess } from '../../../shared/advanceRefunds'
import type { StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { decidePreorderAction } from '../preorders'
import { readDirectory } from '../staffDirectoryRows'
import type { Reader } from './rows'

function denied(): never {
  throw new DirectoryError('Your account cannot perform this advance refund action.', 403)
}

export function verifyRefundSession() {
  if (!sessionCurrent()) denied()
}

export async function refundAuthority(tx: Reader, { username, role }: StaffIdentity, action: Parameters<typeof refundAccess>[1]) {
  verifyRefundSession()
  const grant = await decidePreorderAction(tx, { username, role }, action === 'list' ? undefined : action)
  if (grant) {
    if (!grant.actions.some(a => a === 'approve' || a === 'record')) denied()
    return { actor: username, grant }
  }
  const acting = currentOperator()
  if (!username.trim() || (acting !== undefined && acting !== username) || !refundAccess(role, action)) denied()
  const { accounts, revision } = await readDirectory(tx)
  if (revision && !accounts.some(row => row.username === username && row.active && row.role === role)) denied()
  return { actor: username, grant: null }
}

// Keep the original actor-only return contract for existing consumers.
export async function authorizeRefund(tx: Reader, user: StaffIdentity, action: Parameters<typeof refundAccess>[1]) {
  return (await refundAuthority(tx, user, action)).actor
}
