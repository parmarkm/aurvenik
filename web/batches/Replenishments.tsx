import { useState } from 'react'
import { availableBakery, type BatchPlan } from '../../shared/batches'
import { outstanding } from '../../shared/replenishment'
import { cancelReplenishment, getBatches } from '../api'
import { usePermission } from '../StaffGate'
import { planNumber } from './model'
import { ReplenishmentForm } from './ReplenishmentForm'

export function ReplenishmentQueue({ plans, today, open }: {
  plans: BatchPlan[]; today: string; open: (plan: BatchPlan) => void
}) {
  const entries = plans.flatMap(plan => {
    const quantity = plan.replenishments?.reduce((total, request) => total + outstanding(request), 0) ?? 0
    return quantity > 0 ? [{ plan, quantity }] : []
  })
  if (!entries.length) return null
  return <section className="batch-details">
    <h2>Outlet replenishment</h2>
    {entries.map(({ plan, quantity }) => <button key={plan.number} className="secondary" onClick={() => open(plan)}>
      {plan.name} · {planNumber(plan.number)} · {quantity} requested{plan.output && plan.output.expiry < today ? ' · Expired' : ''}
    </button>)}
  </section>
}

type Props = { plan: BatchPlan; initial?: number; cancelId?: string; saved: (plan: BatchPlan) => void; expired?: boolean }

function useRequestActions({ plan, saved }: Props) {
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const requests = plan.replenishments ?? []
  const limit = Math.max(0, availableBakery(plan) - requests.reduce((total, item) => total + outstanding(item), 0))
  async function reload() {
    try {
      const current = (await getBatches()).plans.find(item => item.number === plan.number)
      if (current) saved(current)
    } catch { warn('Refresh Batches to see the latest requests.') }
  }
  async function cancel(id: string) {
    wait(true)
    warn('')
    try { await cancelReplenishment(plan.number, id); await reload() }
    catch { warn('Could not confirm cancellation. Refresh or retry.') }
    finally { wait(false) }
  }
  return { busy, error, requests, limit, reload, cancel }
}

export function ReplenishmentDetails(props: Props) {
  const { plan, initial, cancelId } = props
  const canRequest = usePermission('receive')
  const { busy, error, requests, limit, reload, cancel } = useRequestActions(props)
  return <section className="batch-details">
    <h3>Replenishment requests</h3>
    {cancelId && <p className="batch-note">Review the remaining units before cancelling. Dispatched stock stays in transit or at the outlet.</p>}
    {!requests.length && !canRequest && <p>No requests from the outlet for this batch.</p>}
    {requests.map((item, index) => (!cancelId || item.operationId === cancelId) && <div className="batch-details request-entry" key={item.operationId}>
      <strong>Request #{index + 1}</strong>
      <span>{item.quantity} requested · {item.sent} dispatched · {item.cancelled ? 'Remaining cancelled' : outstanding(item) + ' pending'}</span>
      {canRequest && outstanding(item) > 0 && <button className="secondary" disabled={busy}
        onClick={() => void cancel(item.operationId)}>Cancel remaining request</button>}
    </div>)}
    {props.expired && <p>Expired stock cannot be requested for sale.</p>}
    {canRequest && !cancelId && <ReplenishmentForm number={plan.number} limit={props.expired ? 0 : limit} initial={initial}
      onSaved={() => void reload()}/>}
    {error && <p role="alert">{error}</p>}
  </section>
}
