import { z } from 'zod'

type Item = Readonly<{ productId: string; original: number }>

const entitlement = z.strictObject({
  scope: z.string().regex(/^[a-f0-9]{64}$/),
  policy: z.literal('R02'),
  policyRevision: z.int().positive(),
  walletRevision: z.int().positive(),
  expiresAt: z.int().positive(),
  rateBps: z.literal([1000, 1050, 1100, 1150, 1200, 1300, 1500, 1750, 2000]),
  remaining: z.int().min(0).max(20000),
  increases: z.array(z.string().min(1).max(64)).max(100),
})

export type Entitlement = z.infer<typeof entitlement>

function sum(lines: readonly Item[]) {
  const total = lines.reduce((value, line) => value + line.original, 0)
  if (!Number.isSafeInteger(total)) throw new RangeError('Invalid basket.')
  return total
}

function rounded(total: number, bps: number) {
  return Number((BigInt(total) * BigInt(bps) + 5000n) / 10000n)
}

// Each pool has its own qualifying lines. Distribute only the final capped amount.
function allocate(lines: readonly Item[], amount: number) {
  const denominator = BigInt(sum(lines))
  const rows = lines.map(({ productId, original }) => {
    const part = BigInt(amount) * BigInt(original)
    return { productId, paise: Number(part / denominator), remainder: part % denominator }
  })
  rows.sort((a, b) => a.remainder === b.remainder
    ? (a.productId < b.productId ? -1 : 1) : a.remainder > b.remainder ? -1 : 1)
  const extra = amount - rows.reduce((value, row) => value + row.paise, 0)
  return new Map(rows.map((row, i) => [row.productId, row.paise + Number(i < extra)]))
}

function check(lines: readonly Item[], offer: Entitlement, scope: string, now: number) {
  const products = new Set(lines.map(item => item.productId))
  const eligible = new Set(offer.increases)
  if (!products.size || products.size !== lines.length || eligible.size !== offer.increases.length ||
      lines.some(item => !Number.isSafeInteger(item.original) || item.original < 1) ||
      offer.increases.some(id => !products.has(id)) || offer.scope !== scope || offer.expiresAt <= now) {
    throw new RangeError('Review the membership offer again.')
  }
  return lines.filter(line => eligible.has(line.productId))
}

export function quoteBenefit(lines: readonly Item[], input: unknown, scope: string, now: number) {
  const parsed = entitlement.safeParse(input)
  if (!parsed.success) throw new RangeError('A confirmed membership offer is required.')
  const offer = parsed.data
  const increased = check(lines, offer, scope, now)
  const lifetime = rounded(sum(lines), 1000)
  const potential = rounded(sum(increased), offer.rateBps - 1000)
  const extra = Math.min(potential, offer.remaining)
  const base = allocate(lines, lifetime)
  const uplift = allocate(increased, extra)
  const allocation = lines.map(({ productId, original }) => {
    const saving = base.get(productId)! + (uplift.get(productId) ?? 0)
    if (saving > original) throw new RangeError('Invalid saving.')
    return { saving, eligible: uplift.has(productId) }
  })
  return { allocation, lifetime, potential, extra, offer }
}
