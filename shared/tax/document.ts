import { z } from 'zod'
import { activityNames, states } from '../siteOptions'
import type { Activity, CheckInput, TaxDocument } from './types'

function label(limit: number) {
  return z.string().regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]*$/u).trim().normalize().max(limit)
}

const money = z.int().nonnegative()
const state = z.string().refine(code => Object.hasOwn(states, code))
const optionalState = z.union([state, z.literal('')])

const activity = z.enum(Object.keys(activityNames) as Activity[])

const line = z.strictObject({
  activity: activity.optional(),
  item: label(100).min(1),
  supply: z.enum(['goods', 'restaurant']),
  amount: money,
  discount: money,
  inclusive: z.boolean(),
  place: z.enum(['delivery', 'handover', 'performance']),
  placeState: state,
  actual: z.strictObject({ cgst: money, sgst: money, utgst: money, igst: money, cess: money }).optional(),
})

export const documentSchema: z.ZodType<TaxDocument> = z.strictObject({
  flow: z.enum(['sale', 'purchase', 'transfer']),
  activity,
  siteId: z.uuid(),
  date: z.iso.date().refine(date => !date.startsWith('0000')),
  reference: label(80).min(1),
  counterparty: label(120),
  supplierState: state,
  shipFrom: optionalState,
  recipientState: optionalState,
  buyer: z.enum(['registered', 'address', 'no-address']),
  destinationId: z.union([z.uuid(), z.literal('')]),
  valuation: label(250),
  roundRupee: z.boolean(),
  lines: z.array(line).min(1).max(30),
})

export const checkInputSchema: z.ZodType<CheckInput> = z.strictObject({
  id: z.uuid(),
  revision: z.int32().nonnegative(),
  companyId: z.uuid(),
  tradingName: z.string().max(80),
  document: documentSchema,
})
