import { useEffect, useState } from 'react'
import type { ClosingRecord, ClosingSettings, ClosingView } from '../../shared/closing'
import { getClosing } from '../api'
import { usePermission } from '../StaffGate'
import { newId } from '../operation'
import type { Counts } from './CloseCounts'

type Period = 'current' | 'previous'
type Query = { period: Period; day?: string }
type Draft = { version: string; id: string; counts: Counts; cash: string }

function useCloseDraft(data?: ClosingView) {
  const [days, setDays] = useState<Record<string, Draft>>({})
  const prior = data && days[data.preview.day]
  const stale = !!prior && prior.version !== data?.preview.version
  const draft = stale ? undefined : prior
  const { cash = '', counts = {}, id = '' } = draft ?? {}
  function edit(amount: string, values: Counts) {
    if (!data || data.record) return
    const { version, day } = data.preview
    setDays({ ...days, [day]: { version, cash: amount, counts: values, id: newId() } })
  }
  function count(batch: number, location: 'bakery' | 'outlet', value?: number) {
    if (counts[batch]?.[location] === value) return
    edit(cash, { ...counts, [batch]: { ...counts[batch], [location]: value } })
  }
  return { id, counts, cash, count, stale, setCash: (value: string) => { if (value !== cash) edit(value, counts) } }
}

function usePreferences(data?: ClosingView) {
  const admin = usePermission('admin')
  const [pending, change] = useState<{ base: string; value: ClosingSettings }>()
  const [opened, expand] = useState(false)
  const base = JSON.stringify(data?.settings)
  const settings = pending && pending.base === base ? pending.value : data?.settings
  return { settings, admin, opened, expand, set: (value: ClosingSettings) => change({ base, value }) }
}

function useLoadClose(query: Query) {
  const [data, setData] = useState<ClosingView>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setData(undefined)
    setError('')
    getClosing(query.period, query.day).then(view => { if (active) setData(view) })
      .catch(cause => { if (active) setError(cause.message) })
    return () => { active = false }
  }, [query])
  function done(record: ClosingRecord) {
    setData(current => current?.preview.day === record.input.day ? { ...current, record } : current)
  }
  return { data, error, done }
}

export function useCloseView() {
  const [query, select] = useState<Query>({ period: 'current' })
  const [day, setDay] = useState('')
  const [busy, setBusy] = useState(false)
  const loaded = useLoadClose(query)
  const draft = useCloseDraft(loaded.data)
  const prefs = usePreferences(loaded.data)
  function history(value: string) {
    setDay(value)
    select({ ...query, day: value })
  }
  return {
    ...loaded, draft, prefs, busy, setBusy, query, day, setDay, history,
    period: (value: Period) => select({ period: value }), reload: () => select({ ...query }),
  }
}

export type CloseView = ReturnType<typeof useCloseView>
