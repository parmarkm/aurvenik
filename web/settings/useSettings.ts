import { useCallback, useEffect, useState } from 'react'
import { defaultSettings, settingsSchema, type Section, type Settings } from '../../shared/settings'
import { ApiError, saveSettings, settings } from '../api'

type Message = { error: boolean; text: string }

function useStoredSettings() {
  const [current, setCurrent] = useState(defaultSettings)
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading')
  const reload = useCallback(async () => {
    setLoad('loading')
    try {
      setCurrent(await settings())
      setLoad('ready')
    } catch {
      setLoad('error')
    }
  }, [])
  useEffect(() => { void reload() }, [reload])
  return { current, load, reload, setCurrent }
}

function useLeaveWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
}

function useDraft(current: Settings) {
  const [draft, edit] = useState<Settings>()
  const [message, notify] = useState<Message>()
  const values = draft ?? current
  const dirty = !!draft && JSON.stringify(draft) !== JSON.stringify(current)
  useLeaveWarning(dirty)
  const discard = () => { edit(undefined); notify(undefined) }
  const change = <K extends Section>(key: K, value: Settings[K]) => {
    edit({ ...values, [key]: value })
    notify(undefined)
  }
  return { values, change, dirty, discard, message, notify }
}

export type Preferences = ReturnType<typeof useSettings>

export function useSettings() {
  const { current, setCurrent, ...loading } = useStoredSettings()
  const { notify, ...draft } = useDraft(current)
  const [busy, setBusy] = useState(false)

  async function save(key: Section) {
    const result = settingsSchema.shape[key].safeParse(draft.values[key])
    if (!result.success) return notify({ error: true, text: result.error.issues[0].message })
    setBusy(true)
    try {
      setCurrent(await saveSettings(key, result.data))
      draft.discard()
      notify({ error: false, text: 'Changes saved' })
    } catch (error) {
      const text = error instanceof ApiError ? error.message : 'Could not save. Check the connection and try again.'
      notify({ error: true, text })
    } finally {
      setBusy(false)
    }
  }
  return { ...loading, ...draft, current, save, busy }
}
