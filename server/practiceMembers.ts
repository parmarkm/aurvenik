import type { MemberDirectory } from './ports/members'

// Fictional practice cards and reserved examples. No link to customer profiles.
const primary = {
  card: 'NUARK-P4M8CX', primaryCard: 'NUARK-P4M8CX', verifiedMobile: '+12025550104',
  revision: 1, familyRevision: 1, status: 'active',
} as const

export const practiceMembers: MemberDirectory = () => [
  primary,
  { ...primary, card: 'NUARK-A7K92P', verifiedMobile: '+12025550103' },
  { ...primary, card: 'NUARK-T6J3BZ', verifiedMobile: '+12025550105', status: 'pending' },
]
