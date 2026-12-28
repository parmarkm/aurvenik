import { DirectoryError } from '../../../shared/directory'
import { refundAccess } from '../../../shared/advanceRefunds'
import type { StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readDirectory } from '../staffDirectoryRows'
import type { Reader } from './rows'

function denied(): never {
  throw new DirectoryError('Your account cannot perform this advance refund action.', 403)
}

export function verifyRefundSession() {
  if (!sessionCurrent()) denied()
}

export async function authorizeRefund(tx: Reader, { username, role }: StaffIdentity, action: Parameters<typeof refundAccess>[1]) {
  verifyRefundSession()
  const acting = currentOperator()
  if (!username.trim() || (acting !== undefined && acting !== username) || !refundAccess(role, action)) denied()
  const { accounts, revision } = await readDirectory(tx)
  if (revision && !accounts.some(row => row.username === username && row.active && row.role === role)) denied()
  return username
}
