import type { Entitlement } from '../../modules/discounts'

// An opaque scope pins the authorized basket and pricing revisions.
// Only a local decision source can associate an offer with that scope.
export type DiscountSource = (query: Readonly<{ scope: string; reference?: string }>) =>
  Promise<{
    scope: string
    reference: string
    expiresAt: number
    rateBps: number
    productIds: string[]
  } | undefined>

// The reader resolves one confirmed wallet-month locally. No commercial facts come from the browser.
export type EntitlementSource = (query: Readonly<{
  companyId: string
  outletId: string
  card: string
  primaryCard: string
  memberRevision: number
  primaryRevision: number
  familyRevision: number
  month: string
  productIds: readonly string[]
  scope: string
}>) => Entitlement | undefined
