import { useState, type FormEvent } from 'react'
import { putClosingSettings } from '../api'
import { businessDate } from '../format'
import type { CloseView } from './useCloseView'

function useSave({ prefs: { settings }, busy, setBusy, query, period }: CloseView) {
  const [error, setError] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!settings || busy) return
    setBusy(true)
    setError('')
    try {
      await putClosingSettings(settings)
      period(query.period)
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
    <form className="workspace-stack" onSubmit={save}>
      <p id="cutoff-help">After the first sale or submitted close, a new cutoff applies at the end of the next trading day.</p>
      <fieldset disabled={busy} className="workspace-fields">
        <label className="workspace-label">Trading-day cutoff (IST)<input className="workspace-control" required type="time" value={settings.cutoff}
          aria-describedby="cutoff-help" onChange={event => set({ ...settings, cutoff: event.target.value })}/></label>
        {data.accounts.length >= 2 && <label className="workspace-label">Designated second signer<select className="workspace-control" value={settings.secondSigner}
          onChange={event => set({ ...settings, secondSigner: event.target.value })}>
          <option value="">Choose a staff account</option>
          {data.accounts.map(account => <option key={account}>{account}</option>)}
        </select></label>}
        <button className="secondary">Save close settings</button>
      </fieldset>
      {data.cutoffEffectiveDay && <p className="workspace-status" role="status">
        Scheduled cutoff · {businessDate(data.cutoffEffectiveDay)} at {data.settings.cutoff} IST
      </p>}
      {error && <p className="workspace-error" role="alert">{error}</p>}
    </form>
  </details>
}
