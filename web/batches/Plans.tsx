import { useState } from 'react'
import { ChevronRight, PackageOpen, Search } from 'lucide-react'
import { usePermission } from '../StaffGate'
import { batchLocations, type BatchPlan } from '../../shared/batches'
import { planCode, planNumber as scanned } from '../../shared/planCode'
import { Photo } from '../Photo'
import { displayDate, planNumber } from './model'

type Props = { plans: BatchPlan[]; today: string; open: (plan: BatchPlan) => void }

function PlanRow({ plan, today, open }: { plan: BatchPlan; today: string; open: () => void }) {
  const { transit } = batchLocations(plan)
  const units = plan.output?.quantity ?? plan.production?.startQuantity ?? plan.quantity
  return <button className="batch-row" onClick={open} aria-label={'View ' + planNumber(plan.number)}>
    <Photo id={plan.productId} name={plan.name}/>
    <span className="batch-title"><b>{plan.name}</b>
      <small>{planNumber(plan.number)} · {plan.purchase ? 'Received from supplier'
        : plan.output ? 'Completed' : plan.production ? plan.production.stage ?? 'In progress' : 'Planned'}</small>
      {plan.purchase && <small>Lot {plan.purchase.lot}{plan.purchase.barcode && ' · ' + plan.purchase.barcode}</small>}
      {transit > 0 && (plan.output && plan.output.expiry < today
        ? <small className="expired-transit">{transit} expired in transit</small>
        : <small>{transit} in transit</small>)}
    </span>
    <strong>{units} {plan.purchase ? 'received' : plan.output ? 'made' : units === 1 ? 'packet' : 'packets'}</strong>
    <span className="batch-day"><small>Manufacture</small>{displayDate(plan.output?.manufactured ?? plan.manufactured)}</span>
    <span className="batch-day"><small>{plan.output ? 'Expiry' : 'Projected expiry'}</small>{displayDate(plan.output?.expiry ?? plan.expiry)}</span>
    <ChevronRight size={18}/>
  </button>
}

function matches(plan: BatchPlan, term: string) {
  const code = scanned(term)
  if (code) return plan.number === code
  return [plan.name, planNumber(plan.number), planCode(plan.number), plan.purchase?.lot, plan.purchase?.barcode]
    .join(' ').toLowerCase().includes(term.trim().toLowerCase())
}

function EmptyPlans() {
  const produce = usePermission('production')
  const receive = usePermission('receive')
  return <div className="batch-empty">
    <PackageOpen size={38}/>
    <h2>No batches planned</h2>
    <p>{produce ? 'Choose Plan batch, then open the saved plan to record output and send stock to the outlet.'
      : 'The chef’s saved batches appear here. The outlet can receive units after dispatch.'}</p>
    {receive && <p>Choose Receive purchase to add a supplier lot directly at the outlet.</p>}
  </div>
}

export function Plans({ plans, open, today }: Props) {
  const [term, search] = useState('')
  if (!plans.length) return <EmptyPlans/>
  const visible = plans.filter(p => matches(p, term))
  return <>
    <div className="batch-list-header">
      <h2>{plans.some(plan => plan.purchase) ? 'Plans and purchases' : 'Saved plans'}</h2>
      <div className="search-box"><Search size={17}/>
        <input aria-label="Search plans" placeholder="Name, lot or plan code" value={term}
          onChange={event => search(event.target.value)} onKeyDown={event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.repeat || !scanned(term) || visible.length !== 1) return
            event.preventDefault()
            open(visible[0])
            search('')
          }}/>
      </div>
    </div>
    {visible.map(item => <PlanRow key={item.operationId} plan={item} today={today} open={() => open(item)}/>)}
    {!visible.length && <p>No matching plans.</p>}
  </>
}
