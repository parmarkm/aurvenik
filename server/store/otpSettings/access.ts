import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { OtpSettingsError } from '../../../shared/otpSettings'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readDirectory } from '../staffDirectoryRows'

function denied(): never {
  throw new OtpSettingsError('Sign in as an active Owner to change OTP settings.', 403)
}

export function checkSession() {
  if (!sessionCurrent()) denied()
}

// The signed-in role can change while a request waits for the write transaction.
export async function authorize(tx: Pick<PgliteDatabase, 'select'>, user: StaffIdentity) {
  checkSession()
  const operator = currentOperator()
  if (operator !== undefined && operator !== user.username) denied()
  const { accounts } = await readDirectory(tx)
  const account = accounts.find(item => item.username === user.username && item.active)
  if (!account || account.role !== user.role || !hasStaffPermission(account.role, 'admin')) denied()
}
