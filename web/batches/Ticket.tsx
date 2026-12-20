import { useState } from 'react'
import { Printer } from 'lucide-react'
import { availableBakery, batchLocations, type BatchPlan } from '../../shared/batches'
import type { ProductStock } from '../../shared/stock'
import { approvedWaste, type WasteLocation } from '../../shared/waste'
import { IngredientCheck } from '../materials/IngredientCheck'
import { usePermission } from '../StaffGate'
import { businessDate, time } from '../format'
import { Modal } from '../Modal'
import { PrintBatchLabel } from './PrintBatchLabel'
import { BatchSlip } from './BatchSlip'
import type { ProductionStage } from '../../shared/productionSchedule'
import { BatchOutputForm, OutputSummary } from './BatchOutputForm'
import { Transfers } from './Transfers'
import { ProductionStatus } from './ProductionStatus'
import { WasteDetails } from './WasteDetails'
import { ReplenishmentDetails } from './Replenishments'
import { PlanDetails } from './PlanDetails'
import { planNumber } from './model'
import { shortageLabels } from './shortageLabels'
import './ticket.css'

const sections = ['Transfers', 'Requests', 'Waste'] as const
type Section = typeof sections[number]
export type TicketTarget = {
  wasteReason?: string; shortageReason?: string
  label?: boolean; stage?: ProductionStage; expiry?: string; days?: number
  pieces?: number[]; ordinal?: number; labels?: number; history?: boolean
  number: number; section?: Section; readyAt?: string; startQuantity?: number
  quantity?: number; dispatching?: number; receiving?: number; replenish?: number; waste?: number; expiredTransfer?: number
  location?: WasteLocation; pendingOnly?: boolean; cancel?: string; review?: { id: string; action: 'approve' | 'reject' }
}
type Props = {
  plan: BatchPlan; target: TicketTarget; today: string; stock?: ProductStock
  onLabel: (job: NonNullable<BatchPlan['labelJob']>) => void
  select: (section: Section) => void; close: () => void; saved: () => void
}

function Production({ plan, today, target, saved }: Props) {
  const produce = usePermission('production')
  const [direct, set] = useState(!!target.quantity)
  const [pending, lock] = useState(false)
  return <>
    {produce && !plan.production && <div className="batch-sections" role="group" aria-label="Production actions">
      <button disabled={pending} aria-pressed={!direct} onClick={() => set(false)}>Start</button>
      <button disabled={pending} aria-pressed={direct} onClick={() => set(true)}>Record output</button>
    </div>}
    {(!direct || plan.production || !produce) &&
      <ProductionStatus plan={plan} suggested={target.readyAt} stage={target.stage} startQuantity={target.startQuantity}
        shortageReason={target.readyAt ? target.shortageReason : undefined}
        saved={saved} editable={produce} busy={pending} lock={lock}/>}
    {produce && (direct || plan.production) &&
      <BatchOutputForm plan={plan} saved={saved} initial={target.quantity} busy={pending} lock={lock}
        shortageReason={target.quantity ? target.shortageReason : undefined}
        today={today} expiry={target.expiry} days={target.days}/>}
    {produce && plan.yieldUnits && <IngredientCheck plan={plan} yieldUnits={plan.yieldUnits}/>}
    {!produce && <p>Transfers become available when the chef confirms actual output.</p>}
  </>
}

function Origin({ plan }: Props) {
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
    <OutputSummary output={plan.output}/>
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
    {plan.output && plan.output.expiry < today ? <strong className="expired-transit">Expired · blocked from sale</strong>
      : available && <strong>{available.outlet} available to sell at outlet</strong>}
  </div>
}

function StockActions(props: Props) {
  const { plan, target, saved, select } = props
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
    {active === 'Transfers' && <Transfers {...props}/>}
    {active === 'Requests' && <ReplenishmentDetails plan={plan} initial={target.replenish} cancelId={target.cancel}
      expired={!!plan.output && plan.output.expiry < props.today} saved={saved}/>}
    {active === 'Waste' && <WasteDetails plan={plan} target={target} refresh={saved}/>}
  </>
}

export function Ticket(props: Props) {
  const { plan, close } = props
  return <Modal title={planNumber(plan.number) + ' · ' + plan.name} close={close}>
    {!props.target.label && <div className="ticket-work">
      {plan.output ? <StockActions {...props}/> : <Production {...props}/>}
      {plan.output && !plan.purchase && <details className="batch-original">
        <summary className="workspace-disclosure">Original production plan</summary>
        <PlanDetails details={plan}/>
      </details>}
    </div>}
    <BatchSlip plan={plan} today={props.today}/>
    <div className="actions ticket-actions">
      {plan.output && !plan.purchase ? <PrintBatchLabel plan={plan} updated={props.onLabel}/>
        : <button className="secondary" onClick={() => window.print()}><Printer size={18}/>{plan.purchase ? 'Print lot' : 'Print plan'}</button>}
      <button className="primary" onClick={close}>Done</button>
    </div>
  </Modal>
}
