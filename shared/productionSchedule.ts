import { z } from 'zod'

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
  const match = /^(start|update) batch #?([0-9]{1,10})(?: for (\d{1,3}) units?)?,? ready (?:at )?(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?: IST)?[.]?$/i.exec(text.trim())
  if (!match) return undefined
  const number = Number(match[2])
  const expectedReadyAt = match[4] + 'T' + match[5] + '+05:30'
  if (number < 1 || number > 2147483647 || !readyTimeSchema.safeParse(expectedReadyAt).success) return undefined
  if (!match[3]) return { number, expectedReadyAt }
  const quantity = startQuantitySchema.safeParse(Number(match[3]))
  if (match[1].toLowerCase() === 'start' && quantity.success) return { number, expectedReadyAt, startQuantity: quantity.data }
}
