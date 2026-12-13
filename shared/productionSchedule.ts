import { z } from 'zod'

export const readyTimeSchema = z.iso.datetime({ offset: true, precision: -1 })
export const productionScheduleSchema = z.strictObject({
  expectedReadyAt: readyTimeSchema,
  revision: z.int().min(0),
})
export type ProductionScheduleInput = z.infer<typeof productionScheduleSchema>
export type ProductionSchedule = ProductionScheduleInput & { startedAt: string; updatedAt: string }

export function productionSchedulePrompt(text: string) {
  const match = /^(?:start|update) batch #?([0-9]{1,10}),? ready (?:at )?(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})(?: IST)?[.]?$/i.exec(text.trim())
  if (!match) return undefined
  const number = Number(match[1])
  const expectedReadyAt = match[2] + 'T' + match[3] + '+05:30'
  if (number < 1 || number > 2147483647 || !readyTimeSchema.safeParse(expectedReadyAt).success) return undefined
  return { number, expectedReadyAt }
}
