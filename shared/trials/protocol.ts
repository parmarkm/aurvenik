import { z } from 'zod'

export const stages = {
  T01: 'Control', T02: 'Texture', T03: 'Flavour', T04: 'Portion',
  T05: 'Delivery', T06: 'Full load', T07: 'Independent repeat',
}
export const sections = {
  lots: 'Lots', weighing: 'Weighing', process: 'Process', assembly: 'Assembly', measurements: 'Measurements',
  panel: 'Guest panel', assessment: 'Chef assessment', transport: 'Holding and transport', costs: 'Costs', decision: 'Decision',
}
export const chefWeights = {
  taste: 20, northIndianFamiliarity: 15, sweetnessOrSaltBalance: 10, texture: 15, freshnessAndAroma: 10,
  aftertaste: 5, design: 10, portionSatisfaction: 5, distinctiveness: 5, wouldOrderAgain: 5,
}
export const keys = <T extends object>(object: T) => Object.keys(object) as (keyof T & string)[]
export type Stage = keyof typeof stages
export type Section = keyof typeof sections
export const id = z.string().trim().min(1).max(180)
export const note = z.string().trim().normalize().max(4000)
export const description = note.min(1)
const rating = z.int().min(1).max(5)
const count = z.int().nonnegative().max(1_000_000_000)
const amount = z.int().nonnegative().max(1_000_000_000_000)

export const ratings = z.partialRecord(z.enum(keys(chefWeights)), rating)
export type ChefRatings = z.infer<typeof ratings>
export const pair = z.strictObject({
  guest: id, first: z.enum(['A', 'B']), vote: z.enum(['A', 'B', 'tie']), liking: rating,
  familiarity: rating, seasoning: rating, eligible: z.boolean(), comment: note, drink: id, temperature: id, age: id,
})
export type GuestPair = z.infer<typeof pair>
export const portion = z.strictObject({
  grams: count.positive(), served: count.max(20), leftoverG: z.number().nonnegative().max(1_000_000_000),
  reorders: count.max(20), pricePaise: count.positive(), costPaise: amount, minutes: count.positive(), daypart: id,
})
export type PortionSize = z.infer<typeof portion>
const lot = z.strictObject({
  material: id, lot: id, unit: id, issued: amount, returned: amount, waste: amount, invoice: id.optional(),
  date: z.iso.date().optional(), ratePaise: amount.optional(), per: amount.positive().optional(),
}).refine(x => x.returned + x.waste <= x.issued, 'Returns and waste exceed the amount issued.')

export const costs = z.strictObject({
  lots: z.array(lot).min(1).max(300), good: count, rejected: count, packagingPaise: amount.optional(),
  labourPaise: amount.optional(), powerPaise: amount.optional(), basis: description,
})
export type TrialCosts = z.infer<typeof costs>
