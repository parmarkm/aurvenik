import { blockedWaste } from '../../shared/waste'
import { useState } from 'react'
import { batchLocations, type BatchPlan } from '../../shared/batches'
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

export function ReplenishmentDetails({ plan, initial, saved }: { plan: BatchPlan; initial?: number; saved: (plan: BatchPlan) => void }) {
  const canRequest = usePermission('receive')
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const requests = plan.replenishments ?? []
  const limit = Math.max(0, batchLocations(plan).bakery - blockedWaste(plan, 'bakery') - requests.reduce((total, item) => total + outstanding(item), 0))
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
  return <section className="batch-details">
    <h3>Replenishment requests</h3>
    {!requests.length && !canRequest && <p>No requests from the outlet for this batch.</p>}
    {requests.map(item => <div key={item.operationId}>
      <span>{item.quantity} requested · {item.sent} dispatched · {item.cancelled ? 'Remaining cancelled' : outstanding(item) + ' pending'}</span>
      {canRequest && outstanding(item) > 0 && <button className="secondary" disabled={busy}
        onClick={() => void cancel(item.operationId)}>Cancel remaining request</button>}
    </div>)}
    {canRequest && <ReplenishmentForm number={plan.number} limit={limit} initial={initial} onSaved={() => void reload()}/>}
    {error && <p role="alert">{error}</p>}
  </section>
}
