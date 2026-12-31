import { randomUUID } from 'node:crypto'
import { privacyNotice } from '../shared/customers'
import type { MemberRequest, MemberResult } from '../shared/membership'
import type { MemberDirectory } from '../server/ports/members'
import { openStore } from '../server/store'
import { kitchenClock, kitchenOrder, operator } from './hold-cancellation-fixture'

export const owner = { username: operator, role: 'admin' } as const
export const session = randomUUID()
export const family = { method: 'id', value: 'NUARK-A7K92P' } as const
export const primary = { method: 'id', value: 'NUARK-P4M8CX' } as const

export function memberCounter(source?: MemberDirectory, clock = kitchenClock, dir?: string) {
  return openStore(dir, clock, false, undefined, false, undefined, source)
}

export function search(basket: MemberRequest['basket'] = kitchenOrder().basket) {
  return { action: 'find', basket, ...privacyNotice, consent: true, lookup: family } as const
}

export function verify(request: ReturnType<typeof search>, result: MemberResult) {
  if (result.status !== 'match') throw new Error('Expected a private comparison')
  return { ...request, action: 'verify', matched: true, reviewRef: result.reviewRef } as const
}
