type Item = { productId: string; original: number }
type Offer = { rateBps: number; productIds: readonly string[] }
const scale = 10_000n

function share({ original, productId }: Item, eligible: boolean, bps: number) {
  if (!Number.isSafeInteger(original) || original <= 0) throw new RangeError('Invalid line amount.')
  const numerator = eligible ? BigInt(original) * BigInt(bps) : 0n
  return { productId, eligible, saving: Number(numerator / scale), remainder: Number(numerator % scale) }
}

// Round once for the basket. Exact ties must be independent of display order.
function distribute(shares: ReturnType<typeof share>[]) {
  const eligible = shares.filter(row => row.eligible)
  const remainder = eligible.reduce((sum, row) => sum + row.remainder, 0)
  const extras = Math.floor((remainder + 5000) / 10000)
  eligible.sort((a, b) => b.remainder - a.remainder || (a.productId < b.productId ? -1 : 1))
  for (const row of eligible.slice(0, extras)) row.saving++
}

export function allocateSavings(items: readonly Item[], offer?: Offer) {
  const ids = new Set(items.map(item => item.productId))
  const eligible = new Set(offer?.productIds)
  if (!ids.size || ids.size !== items.length) throw new RangeError('Choose distinct products.')
  if (offer && (!Number.isInteger(offer.rateBps) || offer.rateBps < 1 || offer.rateBps >= 10000 ||
      !eligible.size || eligible.size !== offer.productIds.length || offer.productIds.some(id => !ids.has(id)))) {
    throw new RangeError('Invalid discount.')
  }
  const shares = items.map(item => share(item, eligible.has(item.productId), offer?.rateBps ?? 0))
  distribute(shares)
  return shares.map(({ saving, eligible }, i) => {
    if (saving >= items[i].original) throw new RangeError('Keep the discount below the line amount.')
    return { saving, eligible }
  })
}
