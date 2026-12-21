import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readDirectory } from '../staffDirectoryRows'
import type { Reader } from './rows'

function denied(): never {
  throw Object.assign(new Error('Only the Owner may review or issue bills.'), { statusCode: 403 })
}

export function checkSession() {
  if (!sessionCurrent()) denied()
}

export async function authorize(tx: Reader, { username, role }: StaffIdentity) {
  checkSession()
  if (!username.trim() || !hasStaffPermission(role, 'admin')) denied()
  const actor = currentOperator()
  if (actor !== undefined && actor !== username) denied()
  const { accounts, revision } = await readDirectory(tx)
  const account = accounts.find(row => row.username === username)
  if (revision && (!account?.active || account.role !== role)) denied()
  return { actor: username, directoryRevision: revision }
}

export type Access = Awaited<ReturnType<typeof authorize>>
