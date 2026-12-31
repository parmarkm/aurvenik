import type { BookingStatus, PickupReview, PickupDraft } from '../../shared/preorders/counter'
import { businessDate, money, time } from '../format'

const advance = { booking: 'at booking', 'before-pickup': 'before pickup', none: 'none' }

export function Status({ row }: { row: BookingStatus }) {
  return <div role="status">
    <strong>Pre-order B{row.reference} · {row.state}</strong>
    <p>{row.outlet} · {businessDate(row.readyAt)} · {time(row.readyAt)} IST</p>
    {row.timing && <p>Reserved · Advance {advance[row.timing]}. Check the balance before taking payment.</p>}
    {row.handover !== undefined && <p>{row.handover
      ? 'Paid. Verify the collector and check for a previous handover. This check does not record collection.'
      : 'Do not hand over. Billing and payment must be complete.'}</p>}
  </div>
}

export function Review({ kind, value }: { kind: PickupDraft['change']['kind']; value: PickupReview }) {
  const { lines, readyAt, total, timing, advance: paid } = value
  return <article aria-label="Pickup review">
    <strong>{businessDate(readyAt)} · {time(readyAt)} IST</strong>
    {lines.map((line, i) => <p key={i}>{line.quantity} × {line.name} · {money(line.price)} each</p>)}
    {kind === 'book' && <><p>Estimate {money(total!)} · Advance {advance[timing]}</p>
      <p>Confirm to reserve stock only. Check the price again at pickup.</p></>}
    {kind === 'cancel' && <p>Release the reservation. {paid ? money(paid) + ' remains due through advance refunds.' : 'No advance received.'}</p>}
    {kind === 'fulfil' && <><p>Invoice {money(total!)} · Advance {money(paid)}</p>
      <strong>Cash due {money(total! - paid)}</strong>
      <p>Confirm after receiving the balance. Check pickup separately before handing over.</p></>}
  </article>
}
