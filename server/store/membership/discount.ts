import { quoteBenefit } from '../../../modules/discounts'
import { DirectoryError } from '../../../shared/directory'
import type { MemberDiscountRequest, MemberDiscountResult } from '../../../shared/memberDiscount'
import type { DiscountSource, EntitlementSource } from '../../ports/discounts'
import type { MemberDirectory } from '../../ports/members'
import { priceAllocated } from '../billing/totals'
import { calendar } from '../checkout'
import { allowanceUsed } from './journal'
import { digest } from './checks'
import type { linkedChecks } from './evidence'

type Context = {
  input: MemberDiscountRequest
  location: Parameters<MemberDirectory>[0]
  checks: ReturnType<typeof linkedChecks>
  sessionScope: string
  clock: () => Date
  actor: string
  claimId?: string
  source?: DiscountSource
  entitlements?: EntitlementSource
}

function unavailable(): never {
  const message = 'Check the member and current discount again, or continue at the regular price.'
  throw Object.assign(new DirectoryError(message, 409), { issue: 'member' })
}

type Reader = Parameters<typeof priceAllocated>[0]

async function confirmed(tx: Reader, ctx: Context, now: Date) {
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
  const wallet = digest('R02-wallet', location.companyId, primary.card)
  const used = await allowanceUsed(tx, wallet, month)
  const scope = digest('R02', facts, input.reviewRef, input.basket, sessionScope, used)
  const offer = ctx.entitlements({ ...facts, scope })
  if (!offer || offer.remaining > 20000 || offer.remaining < 0) return unavailable()
  const entitlement = { ...offer, remaining: Math.max(0, offer.remaining - used) }
  return { scope, entitlement, expires: Math.min(expires, monthEnd), wallet, month, member, primary }
}

async function factsFor(tx: Reader, ctx: Context) {
  try {
    return await confirmed(tx, ctx, ctx.clock())
  } catch {
    return unavailable()
  }
}

function decide(ctx: Context, facts: Awaited<ReturnType<typeof confirmed>>, lines: Parameters<typeof quoteBenefit>[0]) {
  try {
    const now = ctx.clock()
    const { scope, entitlement, expires } = facts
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

export async function memberPrice(
  tx: Parameters<typeof priceAllocated>[0], ctx: Context,
) {
  const { input, clock, actor, source } = ctx
  const facts = await factsFor(tx, ctx)
  const review = { query: input.basket, clock, actor, source, claimId: ctx.claimId }
  const { total, decision } = await priceAllocated(tx, review, lines => decide(ctx, facts, lines))
  const { expires, lifetime, extra, potential, remaining } = decision
  const seconds = Math.floor((expires - clock().getTime()) / 1000)
  const quoteRef = total.reviewRef
  if (seconds < 1 || (input.previousQuote && input.previousQuote !== quoteRef)) unavailable()
  const quote: MemberDiscountResult = { total, quoteRef, lifetime, extra, potential, remaining, seconds }
  return { quote, facts: { ...facts, expires } }
}

export async function discountReview(tx: Reader, ctx: Context): Promise<MemberDiscountResult> {
  return (await memberPrice(tx, ctx)).quote
}
