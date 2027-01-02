import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { HoldError } from '../../../shared/holds'
import { kitchenAllowed, type KitchenAction } from '../../../shared/kitchen/progress'
import type { StaffIdentity } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readSites } from '../sites'
import { readDirectory } from '../staffDirectoryRows'
import { readMapping, readStaffScope } from '../workforce'
import { denied } from './access'

type Reader = Pick<PgliteDatabase, 'select'>

export function checkKitchenSession() {
  if (!sessionCurrent()) denied()
}

export async function kitchenAccess(
  tx: Reader, user: StaffIdentity, installed: boolean, action: KitchenAction | 'queue' | 'ticket',
) {
  checkKitchenSession()
  const operator = currentOperator()
  if (!installed || !user || (operator !== undefined && operator !== user.username)) denied()
  const directory = await readDirectory(tx)
  const active = directory.accounts.find(row => row.username === user.username && row.active)
  if (!active || active.role !== user.role || !kitchenAllowed(active.role, action)) denied()
  const scope = await readStaffScope(tx, user)
  if (scope?.blocked) denied()
  const mapping = await readMapping(tx)
  const outlet = mapping?.outletId
  const site = outlet && (await readSites(tx)).find(row => row.id === outlet)
  if (!site || !mapping || !outlet) throw new HoldError('Ask the Owner to map the kitchen and outlet before using the queue.', 409)
  return {
    actor: active.username, role: active.role, directory: directory.revision, scope,
    company: site.companyId, bakery: mapping.bakeryId, outlet, code: site.code,
  }
}
