import { useState } from 'react'
import { Printer } from 'lucide-react'
import type { BatchPlan } from '../../shared/batches'
import { dispatchBalances, type DispatchBalance } from '../../shared/transfer'
import { businessDate, time } from '../format'
import { Modal } from '../Modal'
import { PlanBarcode } from './PlanBarcode'
import type { TicketTarget } from './Ticket'
import './transfers.css'

type Delivery = { plan: BatchPlan; row: DispatchBalance }

function PieceLabels({ plan, row, close }: Delivery & { close: () => void }) {
  return <Modal title={'Dispatch #' + row.ordinal + ' · Transfer labels'} close={close}>
    <p>Attach one per piece. Use the shared batch code at POS after receipt.</p>
    <div className="piece-slips" data-print-ticket>
      {row.waiting?.map(piece => <div key={piece}>
        <strong>{plan.name}</strong>
        <p>Batch #{plan.number} · Dispatch #{row.ordinal} · Piece {piece}</p>
        {plan.output && <p>Made {plan.output.manufactured} · Expires {plan.output.expiry}</p>}
        <PlanBarcode number={plan.number} piece={piece}/>
        <p>Bakery to outlet only</p>
      </div>)}
    </div>
    <div className="actions">
      <button className="secondary" onClick={close}>Back</button>
      <button className="primary" onClick={() => window.print()}><Printer size={17}/>Print labels</button>
    </div>
  </Modal>
}

function Entry({ plan, row, show, expired }: Delivery & { show: () => void; expired: boolean }) {
  const { send, ordinal, accepted, remaining, inferred, waiting } = row
  const receipts = plan.receipts?.filter(receipt => receipt.dispatchId === send.operationId)
  return <article>
    <strong>Dispatch #{ordinal} · {send.quantity} sent</strong>
    <p>{businessDate(send.dispatchedAt)} · {time(send.dispatchedAt)} IST{send.dispatchedBy && ' · ' + send.dispatchedBy}</p>
    <p>{accepted} accepted · {row.expired} moved after expiry · {remaining} pending</p>
    {!!inferred && <p>{inferred} from older receipts allocated oldest first</p>}
    {receipts?.map(receipt => <p key={receipt.operationId}>
      {receipt.quantity} received · {receipt.receivedBy} · {businessDate(receipt.receivedAt)} · {time(receipt.receivedAt)} IST
      {receipt.pieces && ' · Pieces ' + receipt.pieces.join(', ')}
    </p>)}
    {!!waiting?.length && <p>Awaiting pieces · {waiting.join(', ')}</p>}
    {!!waiting?.length && !expired && <button className="secondary" onClick={show}>Piece labels · #{ordinal}</button>}
    {remaining > 0 && accepted > 0 && <p className="batch-note">Partial delivery. Check the remaining {remaining} with the bakery.</p>}
  </article>
}

type Props = { plan: BatchPlan; target: TicketTarget; expired: boolean }

export function DispatchHistory({ plan, target, expired }: Props) {
  const [labels, select] = useState(target.labels)
  const rows = dispatchBalances(plan)
  const active = rows.find(row => row.ordinal === labels)
  if (!rows.length) return target.history ? <p>No dispatches yet.</p> : null
  const pending = rows.filter(row => row.remaining > 0).length
  return <details className="dispatch-history" open={target.history || !!target.labels || undefined}>
    <summary className="workspace-disclosure">Dispatch history · {pending} open</summary>
    {rows.toReversed().map(row => <Entry key={row.send.operationId} plan={plan} row={row}
      expired={expired} show={() => select(row.ordinal)}/>)}
    {!!active?.waiting?.length && !expired && <PieceLabels plan={plan} row={active} close={() => select(undefined)}/>}
  </details>
}
