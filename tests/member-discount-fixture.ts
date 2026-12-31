import { openStore } from '../server/store'
import type { MemberDirectory } from '../server/ports/members'
import type { DiscountSource, EntitlementSource } from '../server/ports/discounts'
import { practiceEntitlements, practiceMembers } from '../server/practiceMembers'
import { kitchenClock } from './hold-cancellation-fixture'
import { owner, search, session, verify } from './member-fixture'
import { order } from './posSetup'

type Store = Awaited<ReturnType<typeof openStore>>

export function openDiscounts(
  source: EntitlementSource = practiceEntitlements, clock = kitchenClock, members: MemberDirectory = practiceMembers,
  discounts?: DiscountSource, dir?: string,
) {
  return openStore(dir, clock, false, undefined, false, discounts, members, source)
}

export async function identify(store: Store, basket: Parameters<typeof search>[0] = { ...order('coffee', 'bread'), menuRevision: 0 }) {
  const request = search(basket)
  const response = await store.reviewCounterMember(request, owner, session)
  const comparison = verify(request, response)
  const confirmation = await store.reviewCounterMember(comparison, owner, session)
  if (confirmation.status !== 'verified') throw new Error('Practice verification failed')
  return { basket, reviewRef: confirmation.reviewRef }
}
