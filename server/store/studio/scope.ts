import { createHash } from 'node:crypto'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { hasStaffPermission, type StaffIdentity } from '../../../shared/staff'
import { StudioError, type StudioChange } from '../../../shared/studio'
import { sessionCurrent } from '../../operator'
import { readSites } from '../sites'
import { readDirectory } from '../staffDirectoryRows'
import { readMapping, readStaffScope } from '../workforce'

export type Reader = Pick<PgliteDatabase, 'select' | 'execute'>
export type Writer = Reader & Pick<PgliteDatabase, 'insert'>
export type Clock = () => Date
export const readOnly = { accessMode: 'read only', isolationLevel: 'repeatable read' } as const

export function digest(value: string | Uint8Array) {
  return createHash('sha256').update(value).digest('hex')
}

export function denied(): never {
  throw new StudioError('You need access to recipe trials at this bakery.', 403)
}

export async function bakery(tx: Reader, user: StaffIdentity) {
  if (!sessionCurrent() || !user.username.trim() || !hasStaffPermission(user.role, 'production')) denied()
  const directory = await readDirectory(tx)
  const account = directory.accounts.find(row => row.username === user.username)
  if (directory.revision && (!account?.active || account.role !== user.role)) denied()
  const scope = await readStaffScope(tx, user)
  if (scope && (scope.blocked || !scope.recipeTrial)) denied()
  const mapping = await readMapping(tx)
  return (await readSites(tx)).find(site => site.id === mapping?.bakeryId && site.activities.includes('bakery'))
}

export async function authorize(tx: Reader, user: StaffIdentity, siteId?: string) {
  const site = await bakery(tx, user)
  if (!site || (siteId !== undefined && site.id !== siteId)) denied()
  return site
}

export function requireAction(user: StaffIdentity, change: StudioChange) {
  const approvals = ['commitReference', 'evaluatePanel', 'comparePortions', 'prepareSop', 'signReview']
  const safety = change.action === 'recordObservation' && change.observation.safety
  if ((safety || approvals.includes(change.action)) && !hasStaffPermission(user.role, 'reviewStock')) {
    throw new StudioError('An Executive Chef or Owner must review this action.', 403)
  }
  if (['promoteTrial', 'withdrawSop'].includes(change.action) && user.role !== 'admin') {
    throw new StudioError('Only the Owner can release or withdraw a kitchen SOP.', 403)
  }
  if (change.action === 'linkTrialIssue' && user.role !== 'admin') {
    throw new StudioError('Only the Owner can link a previous trial issue.', 403)
  }
}
