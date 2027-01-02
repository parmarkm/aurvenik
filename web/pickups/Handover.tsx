import type { BookingStatus } from '../../shared/preorders/counter'
import { businessDate, receiptNumber, time } from '../format'

function Notice({ row }: { row: BookingStatus }) {
  if (row.handedOverAt) return <p className="workspace-status" role="status">
    Handed over on {businessDate(row.handedOverAt)} · {time(row.handedOverAt)} IST. Do not release this order again.
  </p>
  if (row.adjusted) return <p className="workspace-error">Do not hand over. Ask the Owner to review the adjusted bill.</p>
  if (!row.handover) return <p className="workspace-error">Do not hand over. Billing and payment must be complete.</p>
  if (!row.handoverProof) return <p className="workspace-error">Do not hand over. Check collection with the Owner.</p>
  return <p>Paid. Verify the collector and check for a previous handover, including any earlier paper records.
    Confirm only when handing over these items.</p>
}

type Props = { row: BookingStatus; confirm: () => void; dismiss: () => void }

export function Handover({ row, confirm, dismiss }: Props) {
  return <article className="workspace-stack" aria-label="Handover review">
    {row.receipt && <strong>Receipt {receiptNumber(row.receipt)}</strong>}
    {row.items?.map((item, i) => <p key={i}>{item.quantity} × {item.name}</p>)}
    <Notice row={row}/>
    <div className="actions">
      {row.handover && row.handoverProof && <button type="button" className="primary" onClick={confirm}>Confirm handover</button>}
      <button type="button" className="secondary" onClick={dismiss}>Dismiss</button>
    </div>
  </article>
}
