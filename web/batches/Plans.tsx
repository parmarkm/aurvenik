import { useState } from 'react'
import { ChevronRight, PackageOpen, Search } from 'lucide-react'
import type { BatchPlan } from '../../shared/batches'
import { planCode, planNumber as scanned } from '../../shared/planCode'
import { Photo } from '../Photo'
import { displayDate, planNumber } from './model'

type Props = { plans: BatchPlan[]; open: (plan: BatchPlan) => void }

function PlanRow({ plan, open }: { plan: BatchPlan; open: () => void }) {
  return <button className="batch-row" onClick={open} aria-label={'View ' + planNumber(plan.number)}>
    <Photo id={plan.productId} name={plan.name}/>
    <span className="batch-title"><b>{plan.name}</b><small>{planNumber(plan.number)} · {plan.output ? 'Completed' : plan.production ? 'In progress' : 'Planned'}</small></span>
    <strong>{plan.quantity} {plan.quantity === 1 ? 'packet' : 'packets'}</strong>
    <span className="batch-day"><small>Manufacture</small>{displayDate(plan.manufactured)}</span>
    <span className="batch-day"><small>Projected expiry</small>{displayDate(plan.expiry)}</span>
    <ChevronRight size={18}/>
  </button>
}

function matches(plan: BatchPlan, term: string) {
  const code = scanned(term)
  if (code) return plan.number === code
  return [plan.name, planNumber(plan.number), planCode(plan.number)].join(' ').toLowerCase().includes(term.trim().toLowerCase())
}

export function Plans({ plans, open }: Props) {
  const [term, search] = useState('')
  if (!plans.length) return <div className="batch-empty">
    <PackageOpen size={38}/>
    <h2>No batches planned</h2>
    <p>Start with a menu item that has a recipe.</p>
  </div>
  const visible = plans.filter(p => matches(p, term))
  return <>
    <div className="batch-list-header">
      <h2>Saved plans</h2>
      <div className="search-box"><Search size={17}/>
        <input aria-label="Search plans" placeholder="Search or scan plan code" value={term}
          onChange={event => search(event.target.value)} onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.repeat || !scanned(term) || visible.length !== 1) return
            event.preventDefault()
            open(visible[0])
            search('')
          }}/>
      </div>
    </div>
    {visible.map(item => <PlanRow key={item.operationId} plan={item} open={() => open(item)}/>)}
    {!visible.length && <p>No matching plans.</p>}
  </>
}
