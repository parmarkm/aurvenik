import { quoteBenefit } from '../../../modules/discounts'
import { DirectoryError } from '../../../shared/directory'
import type { MemberDiscountRequest, MemberDiscountResult } from '../../../shared/memberDiscount'
import type { DiscountSource, EntitlementSource } from '../../ports/discounts'
import type { MemberDirectory } from '../../ports/members'
import { priceAllocated } from '../billing/totals'
import { calendar } from '../checkout'
import { digest } from './checks'
import type { linkedChecks } from './evidence'

type Context = {
  input: MemberDiscountRequest
  location: Parameters<MemberDirectory>[0]
  checks: ReturnType<typeof linkedChecks>
  sessionScope: string
  clock: () => Date
  actor: string
  source?: DiscountSource
  entitlements?: EntitlementSource
}

function unavailable(): never {
  throw new DirectoryError('Check the member and current discount again, or continue at the regular price.', 409)
}

function confirmed(ctx: Context, now: Date) {
  const { checks, input, location, sessionScope } = ctx
  const verified = checks.verified(input, location, sessionScope, now.getTime())
  if (!verified || !ctx.entitlements) return unavailable()
  const { member, primary, expires } = verified
  const month = calendar.format(now).slice(0, 7)
  const [year, number] = month.split('-').map(Number)
  const monthEnd = Date.UTC(year, number, 1) - 330 * 60_000
  const facts = {
    ...location, month, card: member.card, primaryCard: primary.card,
    memberRevision: member.revision, primaryRevision: primary.revision, familyRevision: member.familyRevision,
    productIds: input.basket.items.map(item => item.productId),
  }
  const scope = digest('R02', facts, input.reviewRef, input.basket, sessionScope)
  const entitlement = ctx.entitlements({ ...facts, scope })
  return { scope, entitlement, expires: Math.min(expires, monthEnd) }
}

function decide(ctx: Context, lines: Parameters<typeof quoteBenefit>[0]) {
  try {
    const now = ctx.clock()
    const { scope, entitlement, expires } = confirmed(ctx, now)
    const benefit = quoteBenefit(lines, entitlement, scope, now.getTime())
    const { offer, allocation, lifetime, extra, potential } = benefit
    return {
      proof: digest(scope, offer), rateBps: offer.rateBps, allocation,
      expires: Math.min(expires, offer.expiresAt), lifetime, extra, potential, remaining: offer.remaining,
    }
  } catch {
    // Reader failures may include a full card or mobile number.
    return unavailable()
  }
}

export async function discountReview(
  tx: Parameters<typeof priceAllocated>[0], ctx: Context,
): Promise<MemberDiscountResult> {
  const { input, clock, actor, source } = ctx
  const review = { query: input.basket, clock, actor, source }
  const { total, decision } = await priceAllocated(tx, review, lines => decide(ctx, lines))
  const { expires, lifetime, extra, potential, remaining } = decision
  const seconds = Math.floor((expires - clock().getTime()) / 1000)
  const quoteRef = total.reviewRef
  if (seconds < 1 || (input.previousQuote && input.previousQuote !== quoteRef)) unavailable()
  return { total, quoteRef, lifetime, extra, potential, remaining, seconds }
}
