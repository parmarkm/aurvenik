import { useState } from 'react'
import { ChevronRight, PackageOpen, Search } from 'lucide-react'
import type { BatchPlan } from '../../shared/batches'
import { Modal } from '../Modal'
import { Photo } from '../Photo'
import { displayDate, planNumber } from './model'
import { PlanDetails } from './PlanDetails'

function PlanRow({ plan, open }: { plan: BatchPlan; open: () => void }) {
  return <button className="batch-row" onClick={open} aria-label={'View ' + planNumber(plan.number)}>
    <Photo id={plan.productId} name={plan.name}/>
    <span className="batch-title"><b>{plan.name}</b><small>{planNumber(plan.number)}</small></span>
    <strong>{plan.quantity} {plan.quantity === 1 ? 'packet' : 'packets'}</strong>
    <span className="batch-day"><small>Manufacture</small>{displayDate(plan.manufactured)}</span>
    <span className="batch-day"><small>Projected expiry</small>{displayDate(plan.expiry)}</span>
    <ChevronRight size={18}/>
  </button>
}

export function Plans({ plans }: { plans: BatchPlan[] }) {
  const [term, search] = useState('')
  const [plan, open] = useState<BatchPlan>()
  if (!plans.length) return <div className="batch-empty">
    <PackageOpen size={38}/>
    <h2>No batches planned</h2>
    <p>Start with a menu item that has a recipe.</p>
  </div>
  const visible = plans.filter(p => (p.name + ' ' + planNumber(p.number)).toLowerCase().includes(term.trim().toLowerCase()))
  return <>
    <div className="batch-list-header">
      <h2>Saved plans</h2>
      <div className="search-box"><Search size={17}/>
        <input aria-label="Search plans" placeholder="Search items or plan numbers" value={term}
          onChange={event => search(event.target.value)}/>
      </div>
    </div>
    {visible.map(item => <PlanRow key={item.operationId} plan={item} open={() => open(item)}/>)}
    {!visible.length && <p>No matching plans.</p>}
    {plan && <Modal title={planNumber(plan.number)} close={() => open(undefined)}>
      <PlanDetails details={plan}/>
      <button className="secondary" onClick={() => open(undefined)}>Done</button>
    </Modal>}
  </>
}
