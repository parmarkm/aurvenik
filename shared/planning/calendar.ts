import { z } from 'zod'

const periodName = z.string().normalize('NFKC').trim()
  .regex(/^[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]+$/u, 'Use one line for the name.')
  .overwrite(value => value.replace(/\s+/gu, ' ')).max(64)
  .regex(/[\p{L}\p{N}]/u, 'Enter a festival or season name.')

export const periodDetails = z.strictObject({
  name: periodName,
  type: z.enum(['festival', 'season']),
  start: z.iso.date(),
  end: z.iso.date(),
}).refine(p => p.start <= p.end, 'The last day must be on or after the first day.')
  .refine(p => Date.parse(p.end) - Date.parse(p.start) < 366 * 86400000, 'Use at most 366 days per period.')

const period = periodDetails.safeExtend({ id: z.uuid().toLowerCase() })

export type PlanningPeriod = z.infer<typeof period>
export type PlanningCalendar = { periods: PlanningPeriod[]; revision: number }

export function periodKey(p: Pick<PlanningPeriod, 'name' | 'type'>) {
  return p.type + ':' + p.name.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu, ' ')
}

function noOverlaps(values: PlanningPeriod[]) {
  const previousEnd = new Map<string, string>()
  for (const value of values) {
    const key = periodKey(value)
    if (value.start <= (previousEnd.get(key) ?? '')) return false
    previousEnd.set(key, value.end)
  }
  return true
}

export const calendarLimit = 250
export const calendarPeriods = z.array(period).max(calendarLimit)
  .refine(rows => new Set(rows.map(p => p.id)).size === rows.length, 'Each entry needs its own ID.')
  .transform(rows => rows.toSorted((a, b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id)))
  .refine(noOverlaps, 'Dates for the same festival or season cannot overlap.')

export const calendarInputSchema = z.strictObject({
  operationId: z.uuid().toLowerCase(),
  revision: z.int().min(0).max(2_147_483_646),
  periods: calendarPeriods,
})
export type CalendarInput = z.infer<typeof calendarInputSchema>
