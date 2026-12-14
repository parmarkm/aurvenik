import { useState, type FormEvent } from 'react'
import { putClosingSettings } from '../api'
import type { CloseView } from './useCloseView'

function useSave({ prefs: { settings }, busy, setBusy, reload }: CloseView) {
  const [error, setError] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!settings || busy) return
    setBusy(true)
    setError('')
    try {
      await putClosingSettings(settings)
      reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save settings.')
    } finally { setBusy(false) }
  }
  return { error, save }
}

export function CloseSettings(view: CloseView) {
  const { error, save } = useSave(view)
  const { data, prefs: { settings, set, opened, expand }, busy } = view
  if (!data || !settings) return null
  return <details className="workspace-card close-settings" open={opened} onToggle={event => expand(event.currentTarget.open)}>
    <summary className="workspace-disclosure">Close settings</summary>
    <form onSubmit={save}>
      <fieldset disabled={busy} className="workspace-fields">
        <label className="workspace-label">Trading-day cutoff (IST)<input className="workspace-control" required type="time" value={settings.cutoff}
          onChange={event => set({ ...settings, cutoff: event.target.value })}/></label>
        {data.accounts.length >= 2 && <label className="workspace-label">Designated second signer<select className="workspace-control" value={settings.secondSigner}
          onChange={event => set({ ...settings, secondSigner: event.target.value })}>
          <option value="">Choose a staff account</option>
          {data.accounts.map(account => <option key={account}>{account}</option>)}
        </select></label>}
        <button className="secondary">Save close settings</button>
      </fieldset>
      {error && <p className="workspace-error" role="alert">{error}</p>}
    </form>
  </details>
}
