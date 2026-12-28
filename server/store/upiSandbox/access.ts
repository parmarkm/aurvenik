import { DirectoryError } from '../../../shared/directory'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readDirectory } from '../staffDirectoryRows'
import type { Reader } from './attempts'

function denied(): never {
  throw new DirectoryError('This sandbox payment belongs to another operator or outlet.', 403)
}

export function verifySandboxSession() {
  if (!sessionCurrent()) denied()
}

export async function requireSandboxCashier(tx: Reader, { username, role }: StaffIdentity) {
  verifySandboxSession()
  const actor = currentOperator()
  if (!username.trim() || (actor !== undefined && actor !== username) || !hasStaffPermission(role, 'counter')) denied()
  const { accounts, revision } = await readDirectory(tx)
  if (revision && !accounts.some(row => row.username === username && row.active && row.role === role)) denied()
  return username
}

export function checkSandboxScope(owner: string, scope: string, actualScope: string, actor?: string) {
  if (scope !== actualScope || (actor !== undefined && owner !== actor)) denied()
}
