import { useEffect, useState } from 'react'
import type { SandboxUpiView } from '../../shared/upiSandbox'
import { inr } from '../rupee'
import { ApiError } from '../request'
import { list, simulate } from './api'
import { sandboxReference } from './location'

function useDesk(id?: string) {
  const [rows, show] = useState<SandboxUpiView[]>()
  const [error, explain] = useState('')
  const [busy, block] = useState(false)
  async function refresh() {
    try { show(await list(id)) } catch (cause) {
      if (!(cause instanceof ApiError && cause.status === 404)) explain('Unable to load sandbox payment references.')
    }
  }
  useEffect(() => { void refresh() }, [])
  async function decide(id: string, outcome: 'confirmed' | 'failed') {
    block(true)
    explain('')
    try { await simulate({ id, outcome }); await refresh() }
    catch (cause) { explain(cause instanceof Error ? cause.message : 'Could not simulate this outcome.') }
    finally { block(false) }
  }
  return { rows, error, busy, refresh, decide }
}

export function SandboxDesk() {
  const seeded = sandboxReference()
  const [selected, choose] = useState(seeded ?? '')
  const { rows, error, busy, refresh, decide } = useDesk(seeded)
  if (!rows && !error) return null
  const bill = rows?.find(row => row.id === selected)
  return <section className="workspace-card workspace-stack" aria-label="Sandbox UPI">
    <h3>Sandbox UPI</h3>
    {error && <p role="alert">{error}</p>}
    <p>Choose a practice bill to simulate its provider outcome.</p>
    <label className="workspace-label">Sandbox UPI reference
      <select className="workspace-control" value={selected} onChange={event => choose(event.target.value)} disabled={busy}>
        <option value="">Choose a reference</option>
        {rows?.map(row => <option key={row.id} value={row.id}>{inr(row.amount)} · {row.status} · {row.id.slice(0, 8)}</option>)}
      </select>
    </label>
    {bill && <p role="status">{inr(bill.amount)} · {bill.status}</p>}
    <div className="actions">
      <button className="secondary" onClick={refresh} disabled={busy}>Refresh sandbox bills</button>
      {bill?.status === 'pending' && <>
        <button className="primary" onClick={() => void decide(bill.id, 'confirmed')} disabled={busy}>Simulate UPI confirmation</button>
        <button className="secondary" onClick={() => void decide(bill.id, 'failed')} disabled={busy}>Simulate UPI failure</button>
      </>}
    </div>
  </section>
}
