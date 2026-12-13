import { useState, type FormEvent } from 'react'
import type { ClosingView } from '../../shared/closing'
import { putClosingSettings } from '../api'

export function CloseSettings({ data, reload }: { data: ClosingView; reload: () => void }) {
  const [settings, set] = useState(data.settings)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await putClosingSettings(settings)
      reload()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save settings.')
    } finally { setBusy(false) }
  }
  return <details className="workspace-card close-settings">
    <summary className="workspace-disclosure">Close settings</summary>
    <form className="workspace-fields" onSubmit={save}>
      <label className="workspace-label">Trading-day cutoff (IST)<input className="workspace-control" required type="time" value={settings.cutoff}
        onChange={event => set({ ...settings, cutoff: event.target.value })}/></label>
      {data.accounts.length >= 2 && <label className="workspace-label">Designated second signer<select className="workspace-control" value={settings.secondSigner}
        onChange={event => set({ ...settings, secondSigner: event.target.value })}>
        <option value="">Choose a staff account</option>
        {data.accounts.map(account => <option key={account}>{account}</option>)}
      </select></label>}
      <button className="secondary" disabled={busy}>Save close settings</button>
      {error && <p className="workspace-error" role="alert">{error}</p>}
    </form>
  </details>
}
