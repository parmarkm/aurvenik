import { z } from 'zod'
import { reviewReason } from './reviewReason'

export const stages = ['In progress', 'Preparation', 'Proofing', 'Baking', 'Cooling', 'Packing'] as const
export type ProductionStage = typeof stages[number]

export const readyTimeSchema = z.iso.datetime({ offset: true, precision: -1 })
export const shortageReasonSchema = z.string().trim().min(1).max(240)
const startQuantitySchema = z.int().min(1).max(999)

export const shortageFields = {
  shortageReason: shortageReasonSchema.optional(),
  inventoryRevision: z.string().min(1).max(128).optional(),
}

export function pairedShortage(input: { shortageReason?: string; inventoryRevision?: string }) {
  return (input.shortageReason !== undefined) === (input.inventoryRevision !== undefined)
}

export const productionScheduleSchema = z.strictObject({
  expectedReadyAt: readyTimeSchema,
  stage: z.enum(stages).optional(),
  revision: z.int().min(0),
  startQuantity: startQuantitySchema.optional(),
  ...shortageFields,
}).refine(pairedShortage)
export type ProductionScheduleInput = z.infer<typeof productionScheduleSchema>
export type ProductionSchedule = ProductionScheduleInput & { startedAt: string; updatedAt: string }

export function productionSchedulePrompt(text: string) {
  const draft = reviewReason(text)
  if (!draft) return
  const match = /^(start|update) batch #?([0-9]{1,10})(?: for (\d{1,3}) units?)?,? ready (?:at )?(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?: IST)?(?:, stage ([a-z ]+))?[.]?$/i.exec(draft.request)
  if (!match) return undefined
  const number = Number(match[2])
  const expectedReadyAt = match[4] + 'T' + match[5] + '+05:30'
  if (number < 1 || number > 2147483647 || !readyTimeSchema.safeParse(expectedReadyAt).success) return undefined
  const stage = stages.find(value => value.toLowerCase() === match[6]?.toLowerCase())
  if (match[6] && !stage) return
  const shortageReason = draft.reason
  if (shortageReason && !shortageReasonSchema.safeParse(shortageReason).success) return
  if (match[1].toLowerCase() === 'update' && (match[3] || shortageReason)) return
  const startQuantity = Number(match[3])
  if (match[3] && !startQuantitySchema.safeParse(startQuantity).success) return
  return {
    number, expectedReadyAt, ...(stage && { stage }), ...(startQuantity && { startQuantity }),
    ...(shortageReason && { shortageReason }),
  }
}
