import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { DirectoryError } from '../../../shared/directory'
import { hasStaffPermission } from '../../../shared/staff'
import { currentOperator, sessionCurrent } from '../../operator'
import { readDirectory } from '../staffDirectoryRows'
import { readMapping, readStaffScope } from '../workforce'

type Reader = Pick<PgliteDatabase, 'select'>

export function denied(): never {
  throw new DirectoryError('Sign in at the correct counter and review the order again.', 403)
}

export async function holdOutlet(tx: Reader) {
  return (await readMapping(tx))?.outletId ?? null
}

export async function authorize(tx: Reader, actor: string, outlet: string | null) {
  const user = currentOperator()
  if (!actor.trim() || (user !== undefined && user !== actor) || !sessionCurrent()) denied()
  if (outlet !== await holdOutlet(tx)) denied()
  const directory = await readDirectory(tx)
  if (!directory.revision) return
  const active = directory.accounts.find(row => row.username === actor && row.active)
  if (!active || !hasStaffPermission(active.role, 'counter') || (await readStaffScope(tx, active))?.blocked) denied()
}
