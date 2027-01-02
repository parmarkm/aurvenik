import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { CompanyError } from '../../../shared/company'
import { DirectoryError } from '../../../shared/directory'
import { returnAllowed, type ReturnAction } from '../../../shared/returns'
import type { StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readSites } from '../sites'
import { readDirectory } from '../staffDirectoryRows'
import { readMapping, readStaffScope } from '../workforce'

type Reader = Pick<PgliteDatabase, 'select'>

export function denied(): never {
  throw new DirectoryError('Sign in with an authorized account at the original outlet.', 403)
}

export function checkSession() {
  if (!sessionCurrent()) denied()
}

export async function authority(tx: Reader, user: StaffIdentity, action: ReturnAction) {
  checkSession()
  const operator = currentOperator()
  if (!user || (operator !== undefined && operator !== user.username) || !returnAllowed(user.role, action)) denied()
  const { accounts, revision } = await readDirectory(tx)
  if (!revision || !accounts.some(row => row.active && row.username === user.username && row.role === user.role)) denied()
  const scope = await readStaffScope(tx, user)
  if (scope?.blocked) denied()
  const mapping = await readMapping(tx)
  const site = mapping && (await readSites(tx)).find(row => row.id === mapping.outletId)
  if (!site) throw new CompanyError('Ask the Owner to map the outlet before reviewing returns.', 409)
  return {
    actor: user.username, role: user.role, revision, scope, company: site.companyId,
    outlet: site.id, code: site.code, bakery: mapping.bakeryId,
  }
}

export type Grant = Awaited<ReturnType<typeof authority>>
