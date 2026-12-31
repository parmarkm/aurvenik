import { z } from 'zod'
import { CompanyError } from '../../../shared/company'
import type { DiscountSource } from '../../ports/discounts'

const decision = z.strictObject({
  reference: z.uuid(),
  scope: z.string().length(64),
  expiresAt: z.int().positive(),
  rateBps: z.int().min(1).max(9999),
  productIds: z.array(z.string().min(1).max(64)).min(1).max(30),
})

export function staleDecision(): never {
  throw new CompanyError('The discount or bill changed. Review the current order again.', 409)
}

export async function discountFor(
  lookup: DiscountSource | undefined, scope: string, reference: string | undefined, clock: () => Date,
) {
  const result = await lookup?.({ scope, reference })
  if (result === undefined && !reference) return
  const parsed = decision.safeParse(result)
  if (!parsed.success) staleDecision()
  const offer = parsed.data
  if (offer.scope !== scope || (reference && reference !== offer.reference) || offer.expiresAt <= clock().getTime()) {
    staleDecision()
  }
  return offer
}
