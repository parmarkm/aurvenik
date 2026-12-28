import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError } from '../../shared/directory'
import { hasStaffPermission, type StaffIdentity } from '../../shared/staff'
import { currentOperator, sessionCurrent } from '../operator'
import { readDirectory } from './staffDirectoryRows'

function denied(): never {
  throw new DirectoryError('Only the signed-in Owner may perform this operation.', 403)
}

export function verifyOwnerSession() {
  if (!sessionCurrent()) denied()
}

export async function requireOwner(tx: Pick<PgliteDatabase, 'select'>, { username, role }: StaffIdentity) {
  verifyOwnerSession()
  const acting = currentOperator()
  if (!username.trim() || (acting !== undefined && acting !== username) || !hasStaffPermission(role, 'admin')) denied()
  const { accounts, revision } = await readDirectory(tx)
  if (revision && !accounts.some(row => row.username === username && row.active && row.role === role)) denied()
  return username
}
