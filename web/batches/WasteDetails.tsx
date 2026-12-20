import { useRef, useState, type RefObject } from 'react'
import type { BatchPlan } from '../../shared/batches'
import { approvedWaste, blockedWaste, type WasteDecision, type WasteRecord } from '../../shared/waste'
import { ApiError, decideWaste } from '../api'
import { usePermission } from '../StaffGate'
import { businessDate, time } from '../format'
import { WasteForm } from './WasteForm'
import type { TicketTarget } from './Ticket'
import { planNumber } from './model'

export function WasteQueue({ plans, open, anchor }: {
  plans: BatchPlan[]; open: (plan: BatchPlan) => void; anchor: RefObject<HTMLElement | null>
}) {
  const pending = plans.filter(plan => plan.waste?.some(record => record.status === 'pending'))
  if (!pending.length) return null
  return <section className="batch-details waste-queue" tabIndex={-1} ref={anchor} aria-label="Waste awaiting review">
    <h2>Waste awaiting review</h2>
    {pending.map(plan => <button key={plan.number} className="secondary" onClick={() => open(plan)}>
      Review waste · {plan.name} · {planNumber(plan.number)}
    </button>)}
  </section>
}

type Entry = {
  plan: BatchPlan; ordinal: number; record: WasteRecord; refresh: () => void; review?: TicketTarget['review']
}

function useDecision({ plan, record, refresh }: Entry) {
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function decide(decision: WasteDecision) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try { await decideWaste(plan.number, record.operationId, decision); refresh() }
    catch (err) { warn(err instanceof ApiError ? err.message : 'Could not confirm the decision. Retry or refresh.') }
    finally { lock.current = false; wait(false) }
  }
  return { busy, error, decide }
}

function TransferEvidence({ plan, record }: Pick<Entry, 'plan' | 'record'>) {
  const dispatches = plan.dispatches ?? []
  return <div className="batch-note">
    <b>{record.location === 'bakery' ? 'Returned to bakery' : 'Arrived at outlet'} after expiry</b>
    <p>{businessDate(record.reportedAt)} · {time(record.reportedAt)} IST</p>
    {record.dispatchLinks?.map(({ dispatchId, quantity, pieces }) => {
      const index = dispatches.findIndex(send => send.operationId === dispatchId)
      const send = dispatches[index]
      if (!send) return <p key={dispatchId}>{quantity} linked to an earlier dispatch</p>
      return <p key={dispatchId}>Dispatch #{index + 1} · {quantity} of {send.quantity}
        {pieces && ' · Pieces ' + pieces.join(', ')}{' · ' + businessDate(send.dispatchedAt) + ' · ' + time(send.dispatchedAt) + ' IST'}</p>
    })}
    {record.status === 'rejected' && <p>Keep expired units off sale. Report waste here with corrected evidence.</p>}
  </div>
}

function WasteEntry(props: Entry) {
  const { ordinal, record, review } = props
  const reviewStock = usePermission('reviewStock')
  const { busy, error, decide } = useDecision(props)
  const evidence = '/api/waste/photos/' + record.operationId
  return <div className="batch-details waste-entry">
    <strong>Report #{ordinal} · {record.quantity} · {record.location} · {record.status}</strong>
    <p>{record.reason} · {record.reportedBy}{record.decidedBy && ' · Reviewed by ' + record.decidedBy}</p>
    {record.expiredTransfer && <TransferEvidence plan={props.plan} record={record}/>}
    {(review || record.expiredTransfer) && <img src={evidence} alt={'Waste evidence for report #' + ordinal}/>}
    <a href={evidence} target="_blank" rel="noreferrer">View evidence photo</a>
    {reviewStock && record.status === 'pending' && <div className="actions">
      {review?.action !== 'approve' && <button className="secondary" disabled={busy}
        onClick={() => void decide('rejected')}>Reject waste</button>}
      {review?.action !== 'reject' && <button className="primary" disabled={busy}
        onClick={() => void decide('approved')}>Approve waste</button>}
    </div>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function visibleReports(plan: BatchPlan, { review, pendingOnly }: TicketTarget) {
  return (plan.waste ?? []).flatMap((record, index) => {
    if (review && review.id !== record.operationId) return []
    if (pendingOnly && record.status !== 'pending') return []
    return [{ record, ordinal: index + 1 }]
  })
}

type Props = { plan: BatchPlan; target: TicketTarget; refresh: () => void }

export function WasteDetails({ plan, refresh, target }: Props) {
  const { waste: initial, review, pendingOnly, location } = target
  const bakery = usePermission('dispatch')
  const outlet = usePermission('receive')
  const locations = [...(outlet ? ['outlet' as const] : []), ...(bakery && !plan.purchase ? ['bakery' as const] : [])]
  const approved = approvedWaste(plan, 'bakery') + approvedWaste(plan, 'outlet')
  const pending = blockedWaste(plan, 'bakery') + blockedWaste(plan, 'outlet') - approved
  const [open, show] = useState(initial !== undefined)
  return <section className="batch-details">
    <h3>Waste</h3>
    <p>{approved} approved · {pending} awaiting review</p>
    {review && <p className="batch-note">Check the report and photo before you {review.action} this waste.</p>}
    {visibleReports(plan, target).map(entry => <WasteEntry key={entry.record.operationId} plan={plan}
      {...entry} review={review} refresh={refresh}/>)}
    {!pendingOnly && !review && locations.length > 0 && <button className="secondary" onClick={() => show(!open)} aria-expanded={open}>Report waste</button>}
    {open && locations.length > 0 && <WasteForm number={plan.number} initial={initial} locations={locations}
      initialLocation={location} initialReason={target.wasteReason} saved={refresh}/>}
  </section>
}
