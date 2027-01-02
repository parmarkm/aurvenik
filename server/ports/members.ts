import type { MemberDiscountRequest, MemberDiscountResult } from '../../shared/memberDiscount'
import type { MemberRecord } from '../../modules/membership'
import type { MemberRequest, MemberResult, MemberSetup } from '../../shared/membership'
import type { StaffIdentity } from '../../shared/staff'

// An atomic local snapshot for one installation. No network or database handle.
export type MemberDirectory = (scope: Readonly<{ companyId: string; outletId: string }>) => readonly MemberRecord[]

export type ReadMemberSetup = (user: StaffIdentity) => Promise<MemberSetup>

export type ReviewCounterMember = (
  request: MemberRequest, user: StaffIdentity, session: string,
) => Promise<MemberResult>

export type ReviewMemberDiscount = (
  request: MemberDiscountRequest, user: StaffIdentity, session: string,
) => Promise<MemberDiscountResult>

// Remote proof is a read-only projection. It cannot supply local settlement evidence.
export type MemberLookup = (key: Exclude<MemberRequest, { action: 'end' }>['lookup']) => Promise<{
  maskedCard: string
  wallet: 'primary' | 'family'
  displayName: string
  preferences: string[]
  revision: string
  profileBps: number
  checkout: false
} | undefined>
