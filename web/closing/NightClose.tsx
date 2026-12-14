import { newId } from '../operation'
import { useEffect, useState, type FormEvent } from 'react'
import type { ClosingRecord, ClosingView } from '../../shared/closing'
import { getClosing, signClosing, submitClosing } from '../api'
import { money } from '../format'
import { usePromptRoute } from '../PromptRoute'
import { usePermission, useStaff } from '../StaffGate'
import { CloseCounts, completeCounts, type Counts } from './CloseCounts'
import { CloseSettings } from './CloseSettings'
import './closing.css'

function CloseSummary({ data, cash }: { data: ClosingView; cash?: number }) {
  const { preview } = data
  return <>
    <p>Trading day {preview.day} · Cutoff {preview.cutoff} IST</p>
    <p>Expected cash {money(preview.cash)} from {preview.orders} paid orders.</p>
    {cash !== undefined && <p>Cash difference {money(cash - preview.cash)}</p>}
  </>
}

function submissionBlock({ accounts, preview }: ClosingView, username?: string) {
  if (!username) return 'Preview only. Enable staff sign-in with separate cashier and admin accounts in Workspaces → Staff to submit and sign a close.'
  if (accounts.length < 2) return 'A second cashier or admin account is required to sign a close.'
  if (!accounts.includes(preview.secondSigner)) return 'An admin must choose a second signer in Close settings.'
  if (preview.secondSigner === username) return 'You are the designated signer. A different cashier or admin must submit the counts first.'
}

function CloseEntry({ data, done }: { data: ClosingView; done: (record: ClosingRecord) => void }) {
  const [counts, setCounts] = useState<Counts>({})
  const [cash, setCash] = useState('')
  const [id] = useState(newId)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const staff = useStaff().user
  const { preview } = data
  const blocked = submissionBlock(data, staff?.username)
  async function submit(event: FormEvent) {
    event.preventDefault()
    const complete = completeCounts(preview.stock, counts)
    if (!complete || cash === '') return
    setBusy(true)
    setError('')
    try {
      done(await submitClosing({ id, day: preview.day, version: preview.version, cash: Math.round(Number(cash) * 100), counts: complete }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit the close.')
    } finally { setBusy(false) }
  }
  return <form className="workspace-card workspace-stack" onSubmit={submit}>
    {blocked && <p className="workspace-status">{blocked}</p>}
    <CloseSummary data={data} cash={cash === '' ? undefined : Math.round(Number(cash) * 100)}/>
    <p>Count all physical stock, including reserved or expired items still on hand. Stock is captured when you submit.</p>
    <CloseCounts stock={preview.stock} counts={counts}
      change={(batch, location, value) => setCounts(prior => ({ ...prior, [batch]: { ...prior[batch], [location]: value } }))}/>
    <label className="workspace-label">Counted cash (₹)<input className="workspace-control" required type="number" min="0" max="1000000" step="0.01" value={cash}
      onChange={event => setCash(event.target.value)}/></label>
    <button className="primary" disabled={busy || !!blocked}>Submit for second sign-off</button>
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </form>
}

function SubmittedClose({ data, done }: { data: ClosingView & { record: ClosingRecord }; done: (record: ClosingRecord) => void }) {
  const { record } = data
  const staff = useStaff().user
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function sign() {
    setBusy(true)
    setError('')
    try { done(await signClosing(record.input.day)) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not sign the close.') }
    finally { setBusy(false) }
  }
  return <section className="workspace-card workspace-stack">
    <CloseSummary data={data} cash={record.input.cash}/>
    <CloseCounts stock={record.preview.stock} counts={record.input.counts}/>
    <p>Counted cash {money(record.input.cash)} · Submitted by {record.submittedBy} · {record.submittedAt}</p>
    {record.signature ? <p className="workspace-status" role="status">Signed by {record.signature.by} · {record.signature.at}</p> : <>
      <p className="workspace-status" role="status">Awaiting second sign-off from {record.preview.secondSigner}</p>
      {staff?.username === record.preview.secondSigner && <button className="primary" onClick={sign} disabled={busy}>Sign off close</button>}
    </>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
  </section>
}

export function NightClose() {
  const [period, setPeriod] = useState<'current' | 'previous'>('current')
  const [day, setDay] = useState('')
  const [historyDay, openHistory] = useState<string>()
  const [data, setData] = useState<ClosingView>()
  const [error, setError] = useState('')
  const [revision, refresh] = useState(0)
  const admin = usePermission('admin')
  const reload = () => refresh(value => value + 1)
  usePromptRoute({ task: 'closing', submit: reload })
  useEffect(() => {
    let active = true
    setData(undefined)
    setError('')
    getClosing(period, historyDay).then(view => { if (active) setData(view) })
      .catch(cause => { if (active) setError(cause.message) })
    return () => { active = false }
  }, [period, revision, historyDay])
  const done = (record: ClosingRecord) => setData(current => current?.preview.day === record.input.day ? { ...current, record } : current)
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack night-close">
    <h1>Night close</h1>
    <div className="workspace-card workspace-fields close-controls">
      <label className="workspace-label">Trading period<select className="workspace-control" value={historyDay ? '' : period} onChange={event => {
        openHistory(undefined)
        setPeriod(event.target.value === 'previous' ? 'previous' : 'current')
      }}>
        {historyDay && <option value="" disabled>Saved close</option>}
        <option value="current">Current trading day</option><option value="previous">Previous trading day</option>
      </select></label>
      <button className="secondary" onClick={reload}>Refresh</button>
      <form className="workspace-fields" onSubmit={event => { event.preventDefault(); openHistory(day) }}>
        <label className="workspace-label">Saved close date<input className="workspace-control" type="date" required value={day} onChange={event => setDay(event.target.value)}/></label>
        <button className="secondary">Open saved close</button>
      </form>
    </div>
    {period === 'previous' && !historyDay && !data?.record && <p>Cash is for the selected trading day. Physical stock reflects the time of the count.</p>}
    {error && <p className="workspace-error" role="alert">{error}</p>}
    {!data && !error && <p role="status">Loading close…</p>}
    {data && admin && !historyDay && <CloseSettings key={JSON.stringify(data.settings)} data={data} reload={reload}/>}
    {data?.record ? <SubmittedClose key={data.record.input.id} data={{ ...data, record: data.record }} done={done}/>
      : data && <CloseEntry key={data.preview.version} data={data} done={done}/>}
  </div></main>
}
