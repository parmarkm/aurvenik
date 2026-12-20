import { z } from 'zod'
import { periodDetails, type PlanningPeriod } from './calendar'

type Details = Omit<PlanningPeriod, 'id'>
export type PeriodRequest =
  | { action: 'add'; details: Details }
  | { action: 'change'; details: Details; originalStart: string }
  | { action: 'remove'; details: Pick<Details, 'type' | 'name'>; originalStart: string }

const add = /^add (festival|season) (.+?) from (\d{4}-\d\d-\d\d)(?: to (\d{4}-\d\d-\d\d))?$/i
const change = /^change (festival|season) (.+?) starting (\d{4}-\d\d-\d\d) to (\d{4}-\d\d-\d\d)(?: through (\d{4}-\d\d-\d\d))?$/i
const remove = /^remove (festival|season) (.+?) starting (\d{4}-\d\d-\d\d)$/i

export function periodPrompt(text: string): PeriodRequest | undefined {
  if (/[;\r\n]|\b(?:and|then|also) (?:add|change|remove|save|confirm|send|delete|order|post)\b/i.test(text)) return
  const match = add.exec(text) ?? change.exec(text) ?? remove.exec(text)
  if (!match) return
  const [, label, name, date, next, last] = match
  const type = label.toLowerCase() === 'festival' ? 'festival' : 'season'
  if (!z.iso.date().safeParse(date).success || /\b(?:starting|from) \d{4}-/i.test(name)) return
  if (remove.test(text)) {
    const parsed = periodDetails.shape.name.safeParse(name)
    if (parsed.success) return { action: 'remove', details: { type, name: parsed.data }, originalStart: date }
    return
  }
  const dates = next && change.test(text) ? { start: next, end: last ?? next } : { start: date, end: next ?? date }
  const details = periodDetails.safeParse({ name, type, ...dates })
  if (!details.success) return
  if (add.test(text)) return { action: 'add', details: details.data }
  return { action: 'change', details: details.data, originalStart: date }
}
