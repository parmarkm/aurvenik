import { ensure } from './guards'
import { costs, portion, type PortionSize, type TrialCosts } from './protocol'

function paise(numerator: bigint, denominator: bigint) {
  const rounded = (numerator * 2n + denominator) / (2n * denominator)
  ensure(rounded <= BigInt(Number.MAX_SAFE_INTEGER), 'Trial cost exceeds the supported range.')
  return Number(rounded)
}

// All inputs are recorded practice facts. Keep fractional paise until the total or unit is displayed.
export function trialCost(input: TrialCosts) {
  const { lots, good, ...extras } = costs.parse(input)
  const missing: string[] = []
  let amount = 0n, scale = 1n
  for (const key of ['packagingPaise', 'labourPaise', 'powerPaise'] as const) {
    const price = extras[key]
    if (price === undefined) missing.push(key)
    else amount += BigInt(price)
  }
  const usage = lots.map(lot => lot.issued - lot.returned)
  lots.forEach(({ ratePaise, per, material, lot }, i) => {
    if (ratePaise === undefined || !per) missing.push(material + ' · ' + lot)
    else {
      amount = amount * BigInt(per) + BigInt(ratePaise) * BigInt(usage[i]) * scale
      scale *= BigInt(per)
    }
  })
  const totalPaise = missing.length ? null : paise(amount, scale)
  const unitPaise = missing.length || !good ? null : paise(amount, scale * BigInt(good))
  return { usage, totalPaise, unitPaise, missing }
}

function result(size: PortionSize) {
  const { leftoverG, reorders, served, grams, pricePaise, costPaise, minutes } = size
  return {
    leftoverPct: 100 * leftoverG / (served * grams),
    reorderPct: 100 * reorders / served,
    hourPaise: Math.round(60 * (pricePaise * served - costPaise) / minutes),
  }
}

export function comparePortions(productId: string, sizes: PortionSize[]) {
  const applicable = /^(C02|[LH]0[1-8])$/.test(productId)
  const blockers: string[] = []
  const results: ReturnType<typeof result>[] = []
  if (!applicable) return { applicable, blockers: ['N/A · R04 limits T04 to C02 and Coffee Partners.'], results }
  if (sizes.length !== 2 || !sizes.every(size => portion.safeParse(size).success)) {
    return { applicable, blockers: ['Enter both portions with valid amounts.'], results }
  }
  const [a, b] = sizes
  if (a.pricePaise !== b.pricePaise || a.daypart !== b.daypart) blockers.push('Match price and daypart.')
  const targets = productId === 'C02' ? [65, 92] : productId === 'L01' ? [205, 190] : []
  if (a.grams === b.grams || targets.some(g => !sizes.some(s => s.grams === g))) {
    blockers.push(targets.length ? 'Use ' + targets.join(' g and ') + ' g.' : 'Test two different portion sizes.')
  }
  for (const size of sizes) {
    if (size.served !== 20) blockers.push('Serve 20 portions at ' + size.grams + ' g.')
    if (size.reorders > size.served || size.leftoverG > size.served * size.grams) {
      blockers.push('Check leftovers and reorders at ' + size.grams + ' g.')
    } else if (size.served) results.push(result(size))
  }
  return { applicable, blockers, results }
}
