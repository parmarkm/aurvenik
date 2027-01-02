import { usePolicySection } from './preorders/usePolicy'
import { usePaymentSection } from './payments/useSection'
import { useLeaveWarning } from '../useLeaveWarning'
import { usePermission } from '../StaffGate'
import { request } from '../request'
import { useOtpSection } from './otp/useOtpSection'
import type { ProfileIntent } from '../../shared/profilePrompt'
import { useCallback, useEffect, useState } from 'react'
import { defaultSettings, settingsSchema, type Section, type Settings } from '../../shared/settings'
import type { LogoSlot } from '../../shared/branding'
import { ApiError, saveSettings, settings, uploadLogo } from '../api'
import { readLogo, resolveLogos, validateDraft } from '../branding/logos'

type Message = { error: boolean; text: string }
type CounterPreferences = { [K in Section]?: Partial<Settings[K]> }

async function readPreferences(admin: boolean): Promise<Settings> {
  if (admin) return { ...defaultSettings, ...await settings() }
  const values = await request<CounterPreferences>('/api/counter/preferences')
  return {
    general: { ...defaultSettings.general, ...values.general },
    branding: { ...defaultSettings.branding, ...values.branding },
    receipt: { ...defaultSettings.receipt, ...values.receipt },
    ai: { ...defaultSettings.ai, enabled: values.ai?.enabled === true },
  }
}

function useStoredSettings() {
  const admin = usePermission('admin')
  const [current, setCurrent] = useState(defaultSettings)
  const [load, setLoad] = useState<'loading' | 'ready' | 'error'>('loading')
  const reload = useCallback(async () => {
    setLoad('loading')
    try {
      setCurrent(await readPreferences(admin))
      setLoad('ready')
    } catch {
      setLoad('error')
    }
  }, [admin])
  useEffect(() => { void reload() }, [reload])
  return { current, load, reload, setCurrent }
}

function changed(current: Settings, draft: Settings) {
  return (Object.keys(current) as Section[]).some(section => {
    const stored: Record<string, unknown> = current[section]
    const edited: Record<string, unknown> = draft[section]
    return Object.keys(stored).length !== Object.keys(edited).length
      || Object.keys(edited).some(key => stored[key] !== edited[key])
  })
}

function usePrivateProfile(dirty: boolean) {
  const [profile, openProfile] = useState<ProfileIntent>()
  const [privateDirty, markProfile] = useState(false)
  const [pos, showPos] = useState(false)
  const otp = useOtpSection()
  const payments = usePaymentSection()
  const preorders = usePolicySection()
  useLeaveWarning(dirty || privateDirty)
  function close() {
    showPos(false)
    otp.open()
    payments.open()
    preorders.open()
    openProfile(undefined)
    markProfile(false)
  }
  return { pos: { active: pos, show: showPos }, profile, openProfile, privateDirty, markProfile, close, otp, payments, preorders }
}

function useDraft(current: Settings) {
  const [draft, edit] = useState<Settings>()
  const [message, notify] = useState<Message>()
  const [apiKey, setKey] = useState('')
  const [revision, reset] = useState(0)
  const values = draft ?? current
  const dirty = !!apiKey || (!!draft && changed(current, draft))
  const { close, ...profile } = usePrivateProfile(dirty)
  const discard = () => {
    close()
    edit(undefined)
    notify(undefined)
    setKey('')
    reset(n => n + 1)
  }
  const change = <K extends Section>(key: K, value: Settings[K]) => {
    edit({ ...values, [key]: value })
    notify(undefined)
  }
  const changeAI = (ai: Settings['ai'], key: string) => {
    setKey(key)
    change('ai', ai)
  }
  return { values, change, changeAI, dirty, ...profile, discard, message, notify, apiKey, revision }
}

async function validateSection(key: Section, values: Settings) {
  if (key !== 'branding') return settingsSchema.shape[key].safeParse(values[key])
  const draft = validateDraft(values.branding)
  if (!draft.success) return draft
  return settingsSchema.shape.branding.safeParse(await resolveLogos(values.branding, uploadLogo))
}

function logoHandler(draft: ReturnType<typeof useDraft>, setBusy: (busy: boolean) => void) {
  return async (slot: LogoSlot, file: File) => {
    setBusy(true)
    try {
      const logo = await readLogo(file)
      draft.change('branding', { ...draft.values.branding, [slot]: logo })
    } catch (error) {
      draft.notify({ error: true, text: error instanceof Error ? error.message : 'Choose a different image.' })
    } finally { setBusy(false) }
  }
}

type Panels = 'otp' | 'payments' | 'preorders' | 'pos'
type Model = ReturnType<typeof useSettings>
export type Preferences = Omit<Model, Panels> & Partial<Pick<Model, Panels>>

export function useSettings() {
  const { current, setCurrent, ...loading } = useStoredSettings()
  const changes = useDraft(current)
  const { notify, apiKey, ...draft } = changes
  const [busy, setBusy] = useState(false)
  const [readingLogo, setReadingLogo] = useState(false)
  const chooseLogo = logoHandler(changes, setReadingLogo)

  async function save(key: Section) {
    if (key === 'ai' && !draft.values.ai.model) return
    setBusy(true)
    try {
      const result = await validateSection(key, draft.values)
      if (!result.success) return notify({ error: true, text: result.error.issues[0].message })
      setCurrent({ ...defaultSettings, ...await saveSettings(key, result.data, apiKey) })
      draft.discard()
      notify({ error: false, text: 'Changes saved' })
    } catch (error) {
      const text = error instanceof ApiError ? error.message : 'Could not save. Check the connection and try again.'
      notify({ error: true, text })
    } finally {
      setBusy(false)
    }
  }
  return { ...loading, ...draft, current, save, busy: busy || readingLogo || draft.otp.busy || draft.payments.busy || draft.preorders.busy, chooseLogo, readingLogo }
}
