import { useEffect, useState } from 'react'
import type { SupplyBook, SupplyEntry, TrialIssue } from '../../shared/supply'
import { Modal } from '../Modal'
import { useDuty } from '../StaffGate'
import { readSupply } from './api'
import { siteView, type View } from './model'
import { Editor } from './Editor'
import './supply.css'

type Props = {
  codes: string[]; siteId: string; runId: string; name: string; active: boolean; close: () => void
  refresh: () => void; links: Map<string, string>; match?: (id: string, summary: string, reason: string) => void
}

function movement(view: View, change: TrialIssue, row: SupplyEntry) {
  const lot = view.delivery(change.receiptId)
  if (!lot) return 'Missing original lot'
  const qty = (n: number) => view.quantity(lot.code, n)
  const close = view.entries.find(e => e.change.action === 'reconcile' && e.change.issueId === row.operationId)?.change
  const state = close?.action === 'reconcile' ?
    'Used ' + qty(change.quantity - close.returned) + ' incl. ' + qty(close.discarded) + ' discarded · Returned ' + qty(close.returned)
    : 'Open issue'
  return [lot.code, lot.lot, qty(change.quantity), change.trial, row.actor, row.at.slice(0, 10), state].join(' · ')
}

function movements(view: View, props: Props) {
  return view.entries.flatMap(row => {
    const issue = row.change
    if (issue.action !== 'issue') return []
    const run = issue.runId ?? props.links.get(row.operationId)
    if (run && run !== props.runId) return []
    return [{ id: row.operationId, closed: view.entries.some(e => e.change.action === 'reconcile' && e.change.issueId === row.operationId), text: movement(view, issue, row), run }]
  })
}

function Prior({ view, props }: { view: View; props: Props }) {
  const [id, select] = useState('')
  const [reason, set] = useState('')
  const prior = movements(view, props).filter(row => !row.run)
  if (!prior.length || !props.match) return null
  return <details>
    <summary className="workspace-disclosure">Match a prior trial issue</summary>
    <div className="workspace-stack">
      <label className="workspace-label">Unlinked issue
        <select className="workspace-control" value={id} onChange={e => select(e.target.value)}>
          <option value="">Choose the original issue</option>
          {prior.map(row => <option key={row.id} value={row.id}>{row.text} · {row.id}</option>)}
        </select>
      </label>
      <label className="workspace-label">Reason for match
        <input className="workspace-control" value={reason} onChange={e => set(e.target.value)}/>
      </label>
      <button disabled={!id || !reason.trim()} className="secondary"
        onClick={() => props.match?.(id, prior.find(row => row.id === id)!.text, reason)}>Review match</button>
    </div>
  </details>
}

type Action = 'issue' | 'reconcile'
function Ledger({ view, props }: { view: View; props: Props }) {
  const [action, set] = useState<Action>()
  const rows = movements(view, props).filter(row => row.run)
  const intent = { trial: props.name, runId: props.runId }
  if (action) return <Editor view={view} intent={{ ...intent, action }} close={() => set(undefined)}
    reset={props.close} saved={props.refresh}/>
  return <Modal title="Trial materials" close={props.close}>
    <div className="workspace-stack">
      <strong>{view.site?.code} · {props.name}</strong>
      <p>Only confirmed Inventory actions change physical stock. Reconcile every issue, including abandoned runs.</p>
      {rows.length ? rows.map(row => <p key={row.id}>{row.text}</p>) : <p>No issues for this run.</p>}
      <div className="workspace-fields">
        {props.active && !!props.codes.length && <button className="primary" onClick={() => set('issue')}>Issue for trial</button>}
        {props.active && !props.codes.length && <p>Match materials to catalogue codes in a new draft before issuing.</p>}
        {rows.some(row => !row.closed) && <button className="secondary" onClick={() => set('reconcile')}>Reconcile trial</button>}
      </div>
      <Prior props={props} view={view}/>
    </div>
  </Modal>
}

export function TrialLedger(props: Props) {
  const allowed = useDuty('materialReceipt')
  const [book, set] = useState<SupplyBook>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (allowed) readSupply().then(set).catch(() => fail(true))
  }, [allowed])
  if (!allowed || failed || !book) return <Modal title="Trial materials" close={props.close}>
    <p>{!allowed ? 'Material receipt access is required.' : failed ? 'Unable to load site stock. Reopen to retry.' : 'Loading…'}</p>
  </Modal>
  const lots = book.lots.filter(lot => props.codes.includes(lot.code))
  const entries = book.entries.map(entry => {
    if (entry.change.action !== 'issue' || entry.change.runId) return entry
    const runId = props.links.get(entry.operationId)
    return runId ? { ...entry, change: { ...entry.change, runId } } : entry
  })
  const view = siteView({ ...book, lots, entries }, props.siteId)
  return <Ledger props={props} view={view}/>
}
