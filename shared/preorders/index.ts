import { z } from 'zod'
import { directoryUsername, type DirectoryAccount } from '../directory'
import { hasStaffPermission, staffRoles, type StaffIdentity, type StaffRole } from '../staff'
import { refundAccess } from '../advanceRefunds'

export const actions = ['book', 'advance', 'cancel', 'approve', 'record', 'fulfil', 'pickup'] as const
export type PreorderAction = typeof actions[number]
export const actionLabels: Record<PreorderAction, string> = {
  book: 'Book pickup', advance: 'Receive advance', cancel: 'Cancel booking',
  approve: 'Approve advance refund', record: 'Record refund payout', fulfil: 'Final billing', pickup: 'Authorize pickup',
}
const roles = z.enum(staffRoles)
const assignment = z.strictObject({ username: directoryUsername, role: roles })
const grants = z.array(z.enum(actions)).refine(rows => new Set(rows).size === rows.length)
const settings = z.strictObject({
  grants: z.record(roles, grants),
  assigned: z.array(assignment).refine(rows => new Set(rows.map(row => row.username)).size === rows.length),
  address: z.boolean(), pin: z.boolean(),
})

export const policyDraft = z.strictObject({
  id: z.uuid(), companyId: z.uuid(), outletId: z.uuid(), revision: z.int().nonnegative(),
  directoryRevision: z.int().positive(), policy: settings,
  reason: z.string().trim().min(1).max(160).regex(/^[^\p{C}]+$/u),
})
export const policyApproval = policyDraft.extend({ proof: z.string().regex(/^[\da-f]{64}$/) })
export type PreorderPolicy = z.infer<typeof settings>
export type PolicyDraft = z.infer<typeof policyDraft>
export type Approval = z.infer<typeof policyApproval>
export type PolicyEvent = Approval & { actor: string; at: string; before: PreorderPolicy }
export type PolicyView = Pick<PolicyDraft, 'companyId' | 'outletId' | 'directoryRevision' | 'revision' | 'policy'> & {
  accounts: DirectoryAccount[]; history: PolicyEvent[]; outlet: string; enabled: boolean
}
export type PolicyReview = { open?: number; proof: string; gaps: PreorderAction[]; changes: string[] }
export type Authority = Pick<PolicyView, 'companyId' | 'outletId' | 'revision' | 'directoryRevision'> & {
  actions: PreorderAction[]; address: boolean; pin: boolean
}

// Migration only. Once configured, no payment or job-title default can override the saved matrix.
function original(role: StaffRole, action: PreorderAction) {
  if (action === 'approve' || action === 'record') return refundAccess(role, action)
  if (action === 'advance') return hasStaffPermission(role, 'counter')
  return hasStaffPermission(role, 'admin')
}

export function initialPolicy(accounts: DirectoryAccount[]): PreorderPolicy {
  const grants = {} as PreorderPolicy['grants']
  for (const role of staffRoles) grants[role] = actions.filter(key => original(role, key))
  const assigned = accounts.filter(row => row.active && row.role !== 'admin' && grants[row.role].length)
    .map(({ username, role }) => ({ username, role }))
  return { grants, assigned, address: true, pin: true }
}

export function effective(policy: PreorderPolicy, user: StaffIdentity) {
  const assigned = user.role === 'admin' || policy.assigned.some(a => a.username === user.username && a.role === user.role)
  return assigned ? policy.grants[user.role] : []
}

export function normalizePolicy(policy: PreorderPolicy): PreorderPolicy {
  const grants = { ...policy.grants }
  for (const role of staffRoles) grants[role] = actions.filter(key => grants[role].includes(key))
  return { ...policy, grants, assigned: [...policy.assigned].sort((a, b) => a.username.localeCompare(b.username)) }
}
