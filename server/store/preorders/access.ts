import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError } from '../../../shared/directory'
import { effective, initialPolicy, type Authority, type PolicyView, type PreorderAction } from '../../../shared/preorders'
import type { StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readCompany } from '../company'
import { readSites } from '../sites'
import { readDirectory } from '../staffDirectoryRows'
import { readMapping, readStaffScope } from '../workforce'
import { history } from './rows'

type Reader = Pick<PgliteDatabase, 'select'>
export function deny(): never {
  throw new DirectoryError('This pre-order action is unavailable for your account at this outlet.', 403)
}

export function checkSession(user: StaffIdentity) {
  const current = currentOperator()
  if (!sessionCurrent() || (current !== undefined && current !== user.username)) deny()
}

async function active(tx: Reader, user: StaffIdentity) {
  checkSession(user)
  const directory = await readDirectory(tx)
  if (!directory.accounts.some(a => a.active && a.username === user.username && a.role === user.role)) deny()
  if ((await readStaffScope(tx, user))?.blocked) deny()
  return directory
}

export async function view(tx: Reader, user: StaffIdentity, enabled: boolean): Promise<PolicyView> {
  if (user.role !== 'admin') deny()
  const directory = await active(tx, user)
  const company = await readCompany(tx)
  const mapping = await readMapping(tx)
  const site = (await readSites(tx)).find(item => item.id === mapping?.outletId)
  if (!company || !site || site.companyId !== company.id) {
    throw new DirectoryError('Map the selling outlet in General before configuring pre-orders.', 409)
  }
  const entries = await history(tx)
  const last = entries.at(-1)
  if (last && (last.companyId !== company.id || last.outletId !== site.id)) deny()
  const accounts = []
  for (const row of directory.accounts) {
    if (row.active && !(await readStaffScope(tx, row))?.blocked) accounts.push(row)
  }
  checkSession(user)
  return {
    history: entries, accounts, revision: entries.length, companyId: company.id, directoryRevision: directory.revision,
    outletId: site.id, outlet: site.code + ' · ' + site.location, policy: last?.policy ?? initialPolicy(accounts), enabled,
  }
}

// Null is a never-configured installation. An invalid active policy must fail closed.
export async function decidePreorderAction(tx: Reader, user: StaffIdentity, action?: PreorderAction): Promise<Authority | null> {
  const last = (await history(tx)).at(-1)
  if (!last) return null
  const directory = await active(tx, user)
  const { companyId, outletId, policy } = last
  if ((await readCompany(tx))?.id !== companyId || (await readMapping(tx))?.outletId !== outletId) deny()
  const actions = effective(policy, user)
  if (action && !actions.includes(action)) deny()
  checkSession(user)
  return { companyId, outletId, actions, revision: last.revision + 1, directoryRevision: directory.revision,
    address: policy.address, pin: policy.pin }
}
