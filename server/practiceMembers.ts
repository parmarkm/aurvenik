import type { EntitlementSource } from './ports/discounts'
import type { MemberDirectory } from './ports/members'

// Fictional practice cards and reserved examples. No link to customer profiles.
const primary = {
  card: 'NUARK-P4M8CX', primaryCard: 'NUARK-P4M8CX', verifiedMobile: '+12025550104',
  displayName: 'Aman', profileBps: 1750,
  revision: 1, familyRevision: 1, status: 'active',
} as const

export const practiceMembers: MemberDirectory = () => [
  primary,
  { ...primary, displayName: 'Simran', servicePreferences: ['Oat milk'], card: 'NUARK-A7K92P', verifiedMobile: '+12025550103' },
  { ...primary, card: 'NUARK-T6J3BZ', verifiedMobile: '+12025550105', status: 'pending' },
]

// Fictional confirmed family tier. The bread exclusion is only for practice.
export const practiceEntitlements: EntitlementSource = query => {
  if (query.primaryCard !== primary.card || ![primary.card, 'NUARK-A7K92P'].includes(query.card)) return
  const [year, month] = query.month.split('-').map(Number)
  return {
    scope: query.scope, policy: 'R02', policyRevision: 1, walletRevision: 1,
    rateBps: 1750, remaining: 20000, expiresAt: Date.UTC(year, month, 1) - 330 * 60_000,
    increases: query.productIds.filter(id => id !== 'bread'),
  }
}
