import type { KitchenAction, KitchenStatus } from '../../shared/kitchen/progress'
import { businessDate, receiptNumber, time } from '../format'

const stages = { received: 'Received', preparing: 'Preparing', ready: 'Ready', 'handed-over': 'Handed over' }
export const steps = { start: 'Start preparation', ready: 'Mark ready', handoff: 'Hand off' }
export const code = (number: number) => 'KOT ' + receiptNumber(number)
export const stamp = (at: string) => businessDate(at) + ' · ' + time(at) + ' IST'
const reminders: Record<KitchenAction, string> = {
  start: 'Confirm when you begin preparing these items.',
  ready: 'Check the quantities. Confirm when every item is ready for collection.',
  handoff: 'Check the ticket against the goods. Confirm once at the physical exchange.',
}

function guidance(row: KitchenStatus) {
  if (row.stage === 'handed-over') return 'Handoff recorded. Do not release again.'
  if (row.next) return reminders[row.next]
  if (row.stage !== 'ready') return 'Waiting for kitchen staff.'
  return row.paid ? 'Waiting for counter handoff.' : 'Waiting for payment before handoff.'
}

export function Ticket({ row, recovery }: { row: KitchenStatus; recovery?: boolean }) {
  return <div className="kitchen-summary">
    <header><h3>{code(row.number)}</h3><strong data-stage={row.stage}>{stages[row.stage]}</strong></header>
    <p>{row.outlet} · {row.service} · Revision {row.revision}</p>
    <p>{row.paid ? 'Paid' : 'Unpaid'} · {row.stage === 'received' ? 'Held ' + stamp(row.createdAt) : stamp(row.updatedAt)}</p>
    <ul>{row.lines.map((line, index) => <li key={index}>
      <b>{line.quantity} ×</b> {line.name}
    </li>)}</ul>
    {row.stage === 'received' && row.revision > 0 && <p className="workspace-error">
      {row.changedAtPayment ? 'Order changed at payment.' : 'Amended ticket.'} Check food already prepared against these instructions.
    </p>}
    {(!recovery || row.stage === 'handed-over') && <p>{guidance(row)}</p>}
  </div>
}
