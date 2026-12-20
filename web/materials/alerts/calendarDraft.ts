import { calendarPeriods, periodKey, type PlanningPeriod } from '../../../shared/planning/calendar'
import type { PeriodRequest } from '../../../shared/planning/periodPrompt'

export type PeriodDraft = Omit<PlanningPeriod, 'id'> & { id?: string }
type CalendarDraft = { periods: PlanningPeriod[]; editor?: { current?: PeriodDraft }; error?: string }

export function preparePeriod(periods: PlanningPeriod[], request?: PeriodRequest): CalendarDraft {
  if (!request) return { periods }
  if (request.action === 'add') return { periods, editor: { current: request.details } }
  const key = periodKey(request.details)
  const matches = periods.filter(row => periodKey(row) === key && row.start === request.originalStart)
  if (matches.length !== 1) return { periods, error: 'Check the exact name, type and original first day of one period.' }
  const { id } = matches[0]
  if (request.action === 'remove') return { periods: periods.filter(period => period.id !== id) }
  return { periods, editor: { current: { ...request.details, id } } }
}

type PeriodChange = {
  action: 'Add' | 'Change' | 'Remove'
  period: PlanningPeriod
  previous?: PlanningPeriod
}

function same(a: PlanningPeriod, b: PlanningPeriod) {
  return a.name === b.name && a.type === b.type && a.start === b.start && a.end === b.end
}

export function calendarChanges(before: PlanningPeriod[], after: PlanningPeriod[]): PeriodChange[] {
  const originals = new Map(before.map(row => [row.id, row]))
  const changes: PeriodChange[] = []
  for (const period of after) {
    const previous = originals.get(period.id)
    if (!previous) changes.push({ action: 'Add', period })
    else if (!same(previous, period)) changes.push({ action: 'Change', period, previous })
    originals.delete(period.id)
  }
  for (const period of originals.values()) changes.push({ action: 'Remove', period })
  return changes
}

export function putPeriod(periods: PlanningPeriod[], id: string, data: FormData) {
  const start = data.get('start')
  const next = { id, start, end: data.get('end') || start, name: data.get('name'), type: data.get('type') }
  return calendarPeriods.safeParse([...periods.filter(row => row.id !== id), next])
}
