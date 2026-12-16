import { useState } from 'react'
import { Printer } from 'lucide-react'
import { availableBakery, batchLocations, type BatchPlan } from '../../shared/batches'
import type { ProductStock } from '../../shared/stock'
import { approvedWaste, type WasteLocation } from '../../shared/waste'
import { IngredientCheck } from '../materials/IngredientCheck'
import { usePermission } from '../StaffGate'
import { businessDate, time } from '../format'
import { Modal } from '../Modal'
import { PlanBarcode } from './PlanBarcode'
import { BatchOutputForm } from './BatchOutputForm'
import { OutletReceiptForm } from './OutletReceiptForm'
import { ProductionStatus } from './ProductionStatus'
import { WasteDetails } from './WasteDetails'
import { ReplenishmentDetails } from './Replenishments'
import { PurchaseDetails } from './PurchaseDetails'
import { PlanDetails } from './PlanDetails'
import { planNumber } from './model'
import { shortageLabels } from './shortageLabels'
import './ticket.css'

const sections = ['Transfers', 'Requests', 'Waste'] as const
type Section = typeof sections[number]
export type TicketTarget = {
  number: number; section?: Section; readyAt?: string; startQuantity?: number
  quantity?: number; dispatching?: number; receiving?: number; replenish?: number; waste?: number
  location?: WasteLocation; pendingOnly?: boolean; cancel?: string; review?: { id: string; action: 'approve' | 'reject' }
}
type Props = {
  plan: BatchPlan; target: TicketTarget; today: string; stock?: ProductStock
  select: (section: Section) => void; close: () => void; saved: () => void
}

function Production({ plan, target, saved }: Props) {
  const produce = usePermission('production')
  const [direct, set] = useState(!!target.quantity)
  const [pending, lock] = useState(false)
  return <>
    {produce && !plan.production && <div className="batch-sections" role="group" aria-label="Production actions">
      <button disabled={pending} aria-pressed={!direct} onClick={() => set(false)}>Start</button>
      <button disabled={pending} aria-pressed={direct} onClick={() => set(true)}>Record output</button>
    </div>}
    {(!direct || plan.production || !produce) &&
      <ProductionStatus plan={plan} suggested={target.readyAt} startQuantity={target.startQuantity}
        saved={saved} editable={produce} busy={pending} lock={lock}/>}
    {produce && (direct || plan.production) &&
      <BatchOutputForm plan={plan} saved={saved} initial={target.quantity} busy={pending} lock={lock}/>}
    {produce && plan.yieldUnits && <IngredientCheck plan={plan} yieldUnits={plan.yieldUnits}/>}
    {!produce && <p>Transfers become available when the chef confirms actual output.</p>}
  </>
}

function Origin({ plan, saved }: Props) {
  if (plan.purchase) {
    const { receivedBy, receivedAt } = plan.purchase
    return <>
      <strong>{plan.quantity} received from supplier</strong>
      <p>Accepted by {receivedBy} · {businessDate(receivedAt)} · {time(receivedAt)} IST</p>
    </>
  }
  const { bakery, transit, received } = batchLocations(plan)
  const expected = bakery - approvedWaste(plan, 'bakery') - (plan.shortages?.bakery.missing ?? 0)
  return <>
    <BatchOutputForm plan={plan} saved={saved}/>
    <p>{expected}{plan.shortages?.bakery.pending ? ' expected' : ''} in bakery · {transit} in transit · {received} received at outlet</p>
  </>
}

function StockSummary(props: Props) {
  const { plan, today, stock } = props
  const available = stock?.batches.find(batch => batch.number === plan.number)
  return <div className="batch-summary">
    <Origin {...props}/>
    {shortageLabels(plan.shortages).map(label => <p key={label} className="workspace-error">{label}</p>)}
    {!!plan.shortages?.bakery.pending && plan.output && plan.output.expiry >= today &&
      <strong>{availableBakery(plan)} available to send from bakery</strong>}
    {plan.output && plan.output.expiry < today ? <strong>Expired · blocked from sale</strong>
      : available && <strong>{available.outlet} available to sell at outlet</strong>}
  </div>
}

function StockActions(props: Props) {
  const { plan, target, saved, select } = props
  const dispatch = usePermission('dispatch')
  const receive = usePermission('receive')
  if (plan.purchase) return <>
    <StockSummary {...props}/>
    <WasteDetails plan={plan} target={target} refresh={saved}/>
  </>
  const active = target.section ?? 'Transfers'
  return <>
    <StockSummary {...props}/>
    <div className="batch-sections" role="group" aria-label="Batch actions">
      {sections.map(section => <button key={section} aria-pressed={active === section}
        onClick={() => select(section)}>{section}</button>)}
    </div>
    {active === 'Transfers' && <>
      {dispatch && <OutletReceiptForm plan={plan} saved={saved} initial={target.dispatching} dispatch/>}
      {receive && <OutletReceiptForm plan={plan} saved={saved} initial={target.receiving}/>}
    </>}
    {active === 'Requests' && <ReplenishmentDetails plan={plan} initial={target.replenish} cancelId={target.cancel} saved={saved}/>}
    {active === 'Waste' && <WasteDetails plan={plan} target={target} refresh={saved}/>}
  </>
}

export function Ticket(props: Props) {
  const { plan, close } = props
  return <Modal title={planNumber(plan.number) + ' · ' + plan.name} close={close}>
    <div className="ticket-work">
      {plan.output ? <StockActions {...props}/> : <Production {...props}/>}
    </div>
    <div className="plan-slip" data-print-ticket>
      <h3>Practice only · {planNumber(plan.number)}</h3>
      {plan.purchase
        ? <PurchaseDetails name={plan.name} barcode={plan.purchase.barcode} input={{ ...plan, lot: plan.purchase.lot }}/>
        : <PlanDetails details={plan}/>}
      <div className="ticket-code">
        <PlanBarcode number={plan.number}/>
        <p>{plan.purchase ? 'Scan at POS to reserve one unit from this lot.'
          : 'Scan in Batches to open this plan. Scan at POS after outlet receipt.'}</p>
      </div>
    </div>
    <div className="actions ticket-actions">
      <button className="secondary" onClick={() => window.print()}><Printer size={18}/>{plan.purchase ? 'Print lot' : 'Print plan'}</button>
      <button className="primary" onClick={close}>Done</button>
    </div>
  </Modal>
}
