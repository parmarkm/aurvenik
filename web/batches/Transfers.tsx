import { dispatchBalances } from '../../shared/transfer'
import { DispatchHistory } from './DispatchHistory'
import { batchLocations, type BatchPlan } from '../../shared/batches'
import type { WasteLocation } from '../../shared/waste'
import { useDuty } from '../StaffGate'
import type { TicketTarget } from './Ticket'
import { OutletReceiptForm, unconfirmedMovement } from './OutletReceiptForm'
import { WasteForm } from './WasteForm'

type Props = { plan: BatchPlan; target: TicketTarget; today: string; saved: () => void }

function ExpiredTransfers({ plan, target, saved, locations }: Props & { locations: WasteLocation[] }) {
  const { transit } = batchLocations(plan)
  const reports = plan.waste?.filter(item => item.expiredTransfer) ?? []
  return <section className="batch-details">
    <h3>{transit || reports.length ? 'Expired in transit' : 'Expired batch'}</h3>
    {reports.length > 0 && <p className="workspace-status" role="status">
      {reports.reduce((sum, item) => sum + item.quantity, 0)} accounted for after expiry. See Waste for evidence and decisions.
    </p>}
    {transit > 0 ? <p className="batch-note">Count only units that physically arrived or came back.
      Keep them off sale and set aside until the owner or executive chef approves disposal.</p>
      : <p>No units left in transit. Report any waste at its current location under Waste.</p>}
    {locations.length > 0 && <WasteForm number={plan.number} locations={locations} initial={target.expiredTransfer}
      initialLocation={target.location} expiredLimit={transit} rows={dispatchBalances(plan)}
      ordinal={target.ordinal} pieces={target.pieces} saved={saved}/>}
  </section>
}

export function Transfers(props: Props) {
  const { plan, target, today, saved } = props
  const dispatch = useDuty('dispatch')
  const receive = useDuty('productReceipt')
  const expired = !!plan.output && plan.output.expiry < today
  const unresolved = expired && ((dispatch && unconfirmedMovement(plan.number, true)) ||
    (receive && unconfirmedMovement(plan.number, false)))
  const locations: WasteLocation[] = []
  if (receive) locations.push('outlet')
  if (dispatch) locations.push('bakery')
  return <>
    <DispatchHistory plan={plan} target={target} expired={expired}/>
    {!dispatch && !receive && <p className="batch-note">
      Your account can view this batch. An assigned staff member must confirm transfers.
    </p>}
    {dispatch && <OutletReceiptForm plan={plan} saved={saved} initial={target.dispatching}
      pieces={target.dispatching ? target.pieces : undefined} expired={expired} dispatch/>}
    {receive && <OutletReceiptForm plan={plan} saved={saved} initial={target.receiving}
      ordinal={target.ordinal} pieces={target.receiving ? target.pieces : undefined} expired={expired}/>}
    {unresolved && <p className="batch-note">Resolve the earlier stock movement before recording expired units.</p>}
    {expired && !unresolved && <ExpiredTransfers {...props} locations={locations}/>}
  </>
}
