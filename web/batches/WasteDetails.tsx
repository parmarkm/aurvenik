import { useRef, useState } from 'react'
import type { BatchPlan } from '../../shared/batches'
import { approvedWaste, blockedWaste, type WasteDecision, type WasteRecord } from '../../shared/waste'
import { ApiError, decideWaste } from '../api'
import { usePermission } from '../StaffGate'
import { WasteForm } from './WasteForm'
import { planNumber } from './model'

export function WasteQueue({ plans, open }: { plans: BatchPlan[]; open: (plan: BatchPlan) => void }) {
  const pending = plans.filter(plan => plan.waste?.some(record => record.status === 'pending'))
  if (!pending.length) return null
  return <section className="batch-details">
    <h2>Waste awaiting review</h2>
    {pending.map(plan => <button key={plan.number} className="secondary" onClick={() => open(plan)}>
      Review waste · {plan.name} · {planNumber(plan.number)}
    </button>)}
  </section>
}

function WasteEntry({ number, record, approved, refresh }: {
  number: number; record: WasteRecord; approved: boolean; refresh: () => void
}) {
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function decide(decision: WasteDecision) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try { await decideWaste(number, record.operationId, decision); refresh() }
    catch (err) { warn(err instanceof ApiError ? err.message : 'Could not confirm the decision. Retry or refresh.') }
    finally { lock.current = false; wait(false) }
  }
  return <div className="batch-details waste-entry">
    <strong>{record.quantity} · {record.location} · {record.status}</strong>
    <p>{record.reason} · {record.reportedBy}{record.decidedBy && ' · Reviewed by ' + record.decidedBy}</p>
    <a href={'/api/waste/photos/' + record.operationId} target="_blank" rel="noreferrer">View evidence photo</a>
    {approved && record.status === 'pending' && <div className="actions">
      <button className="secondary" disabled={busy} onClick={() => void decide('rejected')}>Reject waste</button>
      <button className="primary" disabled={busy} onClick={() => void decide('approved')}>Approve waste</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>
}

export function WasteDetails({ plan, refresh, initial }: { plan: BatchPlan; initial?: number; refresh: () => void }) {
  const admin = usePermission('admin')
  const bakery = usePermission('dispatch')
  const outlet = usePermission('receive')
  const locations = [...(outlet ? ['outlet' as const] : []), ...(bakery ? ['bakery' as const] : [])]
  const approved = approvedWaste(plan, 'bakery') + approvedWaste(plan, 'outlet')
  const pending = blockedWaste(plan, 'bakery') + blockedWaste(plan, 'outlet') - approved
  const [open, show] = useState(initial !== undefined)
  return <section className="batch-details">
    <h3>Waste</h3>
    <p>{approved} approved · {pending} awaiting review</p>
    {plan.waste?.map(record => <WasteEntry key={record.operationId} number={plan.number}
      record={record} approved={admin} refresh={refresh}/>)}
    {locations.length > 0 && <button className="secondary" onClick={() => show(!open)} aria-expanded={open}>Report waste</button>}
    {open && locations.length > 0 && <WasteForm number={plan.number} initial={initial} locations={locations} saved={refresh}/>}
  </section>
}
