import { calendarPeriods, type PlanningPeriod } from '../../../shared/planning/calendar'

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
