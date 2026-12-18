import { useRef, useState } from 'react'
import { calendarInputSchema, type CalendarInput, type PlanningCalendar } from '../../../shared/planning/calendar'
import { ApiError, request } from '../../request'
import { recoverable } from '../bills/pending'

const recovery = recoverable('aurvenik.material.calendar.v1',
  raw => calendarInputSchema.safeParse(raw).data,
  (input: CalendarInput) => request<PlanningCalendar>('/api/materials/calendar', input, 'PUT'))

function failure(cause: unknown, stored: boolean) {
  if (cause instanceof ApiError) return cause.message
  return stored ? 'Calendar save unconfirmed. Retry the same dates.' : 'Allow session storage before saving the calendar.'
}

export function useCalendarSave(refresh: () => void, close: () => void) {
  const [pending, remember] = useState(recovery.pending)
  const [error, warn] = useState('')
  const [conflict, block] = useState(false)
  const [busy, wait] = useState(false)
  const lock = useRef(false)
  async function save(input: CalendarInput) {
    if (lock.current || conflict) return
    lock.current = true
    wait(true)
    warn('')
    try {
      await recovery.post(pending ?? input)
      refresh()
      close()
    } catch (cause) {
      const retry = recovery.pending()
      remember(retry)
      warn(failure(cause, !!retry))
      if (cause instanceof ApiError && cause.status === 409) { block(true); refresh() }
    } finally { lock.current = false; wait(false) }
  }
  return { pending, error, conflict, busy, save, clear: () => warn('') }
}
