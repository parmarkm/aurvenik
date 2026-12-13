import { Printer } from 'lucide-react'
import type { BatchPlan } from '../../shared/batches'
import { usePermission } from '../StaffGate'
import { Modal } from '../Modal'
import { PlanBarcode } from './PlanBarcode'
import { BatchOutputForm } from './BatchOutputForm'
import { OutletReceiptForm } from './OutletReceiptForm'
import { PlanDetails } from './PlanDetails'
import { planNumber } from './model'
import './ticket.css'

export function Ticket({ plan, close, saved, initial, receiving }: { plan: BatchPlan; close: () => void; saved: (plan: BatchPlan) => void; initial?: number; receiving?: number }) {
  const produce = usePermission('production')
  const dispatch = usePermission('dispatch')
  const receive = usePermission('receive')
  return <Modal title={planNumber(plan.number)} close={close}>
    <div className="plan-slip" data-print-ticket>
      <h3>Practice only · {planNumber(plan.number)}</h3>
      <PlanDetails details={plan}/>
      <div className="ticket-code">
        <PlanBarcode number={plan.number}/>
        <p>Internal plan only · Scan in Batches</p>
      </div>
    </div>
    {(produce || plan.output) && <BatchOutputForm plan={plan} saved={saved} initial={initial}/>}
    {plan.output && dispatch && <OutletReceiptForm plan={plan} saved={saved} dispatch/>}
    {plan.output && <OutletReceiptForm plan={plan} saved={saved} initial={receiving} readOnly={!receive}/>}
    <div className="actions ticket-actions">
      <button className="secondary" onClick={() => window.print()}><Printer size={18}/>Print plan</button>
      <button className="primary" onClick={close}>Done</button>
    </div>
  </Modal>
}
