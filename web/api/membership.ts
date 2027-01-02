import { memberDiscountResult, type MemberDiscountRequest } from '../../shared/memberDiscount'
import { memberSetup, memberResult, type MemberRequest } from '../../shared/membership'
import { request } from '../request'

export async function readMemberSetup() {
  return memberSetup.parse(await request<unknown>('/api/checkout/member-setup'))
}

export async function reviewCounterMember(input: MemberRequest) {
  return memberResult.parse(await request<unknown>('/api/checkout/member', input))
}

export async function reviewMemberDiscount(input: MemberDiscountRequest) {
  return memberDiscountResult.parse(await request<unknown>('/api/checkout/member-discount', input))
}
