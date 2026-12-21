import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CustomerError } from '../../../shared/customers'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readCompany } from '../company'
import { readDirectory } from '../staffDirectoryRows'
import { readStaffScope } from '../workforce'

export type Reader = Pick<PgliteDatabase, 'select'>
export type Writer = Pick<PgliteDatabase, 'select' | 'insert' | 'execute'>
export type Access = { actor: string; companyId: string }

function denied(): never {
  throw new CustomerError('Only an active counter account can access a customer record.', 403)
}

export function checkSession() {
  if (!sessionCurrent()) denied()
}

export async function authorize(tx: Reader, user: StaffIdentity | string): Promise<Access> {
  checkSession()
  const actor = typeof user === 'string' ? user : user.username
  const operator = currentOperator()
  if (!actor || (operator !== undefined && actor !== operator)) denied()
  const { accounts } = await readDirectory(tx)
  const account = accounts.find(row => row.username === actor && row.active)
  if (!account || !hasStaffPermission(account.role, 'counter')) denied()
  if (typeof user !== 'string' && account.role !== user.role) denied()
  if ((await readStaffScope(tx, account))?.blocked) denied()
  const company = await readCompany(tx)
  if (!company) throw new CustomerError('Record the legal company in General before using customer profiles.')
  return { actor, companyId: company.id }
}
