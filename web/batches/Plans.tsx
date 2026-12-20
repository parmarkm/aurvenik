import { useState } from 'react'
import { ChevronRight, PackageOpen, Search } from 'lucide-react'
import { batchWorkspace } from './workspace'
import { useDuty, usePermission, useStaff } from '../StaffGate'
import { batchLocations, type BatchPlan } from '../../shared/batches'
import { planCode, planNumber as scanned } from '../../shared/planCode'
import { Photo } from '../Photo'
import { displayDate, planNumber } from './model'

type Props = { plans: BatchPlan[]; today: string; open: (plan: BatchPlan) => void }

type Row = { plan: BatchPlan; today: string; open: () => void; incoming?: boolean }

function PlanRow({ plan, today, open, incoming }: Row) {
  const { transit } = batchLocations(plan)
  const units = plan.output?.quantity ?? plan.production?.startQuantity ?? plan.quantity
  return <button className="batch-row" onClick={open} aria-label={'View ' + planNumber(plan.number)}>
    <Photo id={plan.productId} name={plan.name}/>
    <span className="batch-title"><b>{plan.name}</b>
      <small>{planNumber(plan.number)} · {plan.purchase ? 'Received from supplier'
        : plan.output ? 'Completed' : plan.production ? plan.production.stage ?? 'In progress' : 'Planned'}</small>
      {plan.purchase && <small>Lot {plan.purchase.lot}{plan.purchase.barcode && ' · ' + plan.purchase.barcode}</small>}
      {incoming && <small>{units} made</small>}
      {!incoming && transit > 0 && (plan.output && plan.output.expiry < today
        ? <small className="expired-transit">{transit} expired in transit</small>
        : <small>{transit} in transit</small>)}
    </span>
    {incoming ? <strong>{transit} in transit</strong> : <strong>{units} {plan.purchase ? 'received' : plan.output ? 'made' : units === 1 ? 'packet' : 'packets'}</strong>}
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
  const receive = useDuty('productReceipt')
  const dispatch = useDuty('dispatch')
  return <div className="batch-empty">
    <PackageOpen size={38}/>
    <h2>{receive && !produce ? 'No product deliveries yet' : 'No batches planned'}</h2>
    <p>{produce ? 'Choose Plan batch, then open the saved plan to record output' + (dispatch ? ' and send stock to the outlet.' : '.')
      : 'The chef’s saved batches appear here. The outlet can receive units after dispatch.'}</p>
    {receive && <p>Choose Receive resale product for packaged goods sold as supplied.</p>}
  </div>
}

function productGroups(plans: BatchPlan[], today: string, outlet: boolean) {
  const incoming: BatchPlan[] = []
  const other: BatchPlan[] = []
  for (const plan of plans) {
    if (outlet && !plan.purchase && plan.output && plan.output.expiry >= today && batchLocations(plan).transit > 0) {
      incoming.push(plan)
    } else other.push(plan)
  }
  return { incoming, other }
}

function PlanList({ plans, open, today, incoming }: Props & { incoming?: boolean }) {
  return plans.map(plan => <PlanRow key={plan.operationId} plan={plan} today={today} incoming={incoming} open={() => open(plan)}/>)
}

type SearchProps = {
  term: string; search: (value: string) => void; open: Props['open']; visible: BatchPlan[]
}

function PlanSearch({ term, search, open, visible }: SearchProps) {
  return <div className="search-box"><Search size={17}/>
    <input aria-label="Search plans" placeholder="Name, lot or plan code" value={term}
      onChange={event => search(event.target.value)} onKeyDown={event => {
        if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.repeat || !scanned(term) || visible.length !== 1) return
        event.preventDefault()
        open(visible[0])
        search('')
      }}/>
  </div>
}

export function Plans({ plans, open, today }: Props) {
  const [term, search] = useState('')
  const { outlet } = batchWorkspace(useStaff().user?.role)
  const receive = useDuty('productReceipt')
  if (!plans.length) return <EmptyPlans/>
  const visible = plans.filter(p => matches(p, term))
  const { incoming, other } = productGroups(visible, today, outlet)
  const title = plans.some(plan => plan.purchase) ? 'Batches and resale lots' : 'Saved plans'
  return <>
    <div className="batch-list-header">
      <h2>{outlet ? (incoming.length ? 'Incoming from bakery' : 'Product batches') : title}</h2>
      <PlanSearch term={term} search={search} open={open} visible={visible}/>
    </div>
    {incoming.length > 0 && <>
      {receive && <p className="delivery-hint">Open a batch and confirm the quantity that arrived.</p>}
      <PlanList incoming plans={incoming} today={today} open={open}/>
      {other.length > 0 && <h2 className="other-batches">Other batches and lots</h2>}
    </>}
    <PlanList plans={other} today={today} open={open}/>
    {!visible.length && <p>No matching plans.</p>}
  </>
}
