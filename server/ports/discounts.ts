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
