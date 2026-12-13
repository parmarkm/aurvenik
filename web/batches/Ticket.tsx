import { Printer } from 'lucide-react'
import type { BatchPlan } from '../../shared/batches'
import { Modal } from '../Modal'
import { PlanBarcode } from './PlanBarcode'
import { PlanDetails } from './PlanDetails'
import { planNumber } from './model'
import './ticket.css'

export function Ticket({ plan, close }: { plan: BatchPlan; close: () => void }) {
  return <Modal title={planNumber(plan.number)} close={close}>
    <div className="plan-slip" data-print-ticket>
      <h3>Practice only · {planNumber(plan.number)}</h3>
      <PlanDetails details={plan}/>
      <div className="ticket-code">
        <PlanBarcode number={plan.number}/>
        <p>Internal plan only · Scan in Batches</p>
      </div>
    </div>
    <div className="actions ticket-actions">
      <button className="secondary" onClick={() => window.print()}><Printer size={18}/>Print plan</button>
      <button className="primary" onClick={close}>Done</button>
    </div>
  </Modal>
}
