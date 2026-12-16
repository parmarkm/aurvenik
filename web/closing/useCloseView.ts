import { useEffect, useState } from 'react'
import type { ClosingSettings, ClosingView } from '../../shared/closing'
import { getClosing } from '../api'
import { usePermission } from '../StaffGate'
import { newId } from '../operation'
import type { Counts } from './CloseCounts'
import type { ShortageRequest } from './ShortagePanel'
import { useSignedUpdates } from './useSignedUpdates'

type Period = 'current' | 'previous'
type Query = { period: Period; day?: string }
type Draft = { version: string; id: string; counts: Counts; cash: string }

function useCloseDraft(data?: ClosingView) {
  const [days, setDays] = useState<Record<string, Draft>>({})
  const key = data?.record?.input.id ?? data?.preview.day
  const prior = key ? days[key] : undefined
  const stale = !!prior && prior.version !== data?.preview.version
  const draft = stale ? undefined : prior
  const { cash = '', counts = {}, id = '' } = draft ?? {}
  function edit(amount: string, values: Counts) {
    if (!key || !data || (data.record && !data.recount)) return
    setDays({ ...days, [key]: { version: data.preview.version, cash: amount, counts: values, id: newId() } })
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
  const editing = data?.recount ? { ...data, preview: data.recount } : data
  const signed = !data?.recount && data?.record?.signature ? data.record.input : undefined
  const { warning, revision } = useSignedUpdates(signed, setData)
  return { data: editing, error: error || warning, revision }
}

function useCloseNavigation() {
  const [query, navigate] = useState<Query>({ period: 'current' })
  const [shortage, reviewShortage] = useState<ShortageRequest>()
  function select(next: Query) {
    reviewShortage(undefined)
    navigate(next)
  }
  return { query, select, shortage, reviewShortage }
}

export function useCloseView() {
  const { query, select, shortage, reviewShortage } = useCloseNavigation()
  const [day, setDay] = useState('')
  const [busy, setBusy] = useState(false)
  const loaded = useLoadClose(query)
  const draft = useCloseDraft(loaded.data)
  const prefs = usePreferences(loaded.data)
  function history(value: string) {
    setDay(value)
    select({ ...query, day: value })
  }
  function reload() {
    const submitted = loaded.data?.record
    if (submitted) history(submitted.input.day)
    else select({ ...query })
  }
  return {
    ...loaded, draft, prefs, shortage, reviewShortage, busy, setBusy, query, day, setDay, history, reload,
    period: (value: Period) => select({ period: value }),
  }
}

export type CloseView = ReturnType<typeof useCloseView>
