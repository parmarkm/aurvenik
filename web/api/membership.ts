import { memberResult, type MemberRequest } from '../../shared/membership'
import { request } from '../request'

export async function reviewCounterMember(input: MemberRequest) {
  return memberResult.parse(await request<unknown>('/api/checkout/member', input))
}
