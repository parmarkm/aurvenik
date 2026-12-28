import type { TenderAllocation } from '../../shared/tender'
import { inr } from '../rupee'
import './tender.css'

const labels = { cash: 'Cash', upi: 'UPI', card: 'Card' } as const
const methods = ['cash', 'upi', 'card'] as const

export function CapturedAmounts({ tender }: { tender: TenderAllocation }) {
  return <dl className="tender-totals" aria-label="Payment amounts">
    {methods.map(key => {
      const amount = tender[key]
      return amount ? <div key={key}><dt>{labels[key]}</dt><dd>{inr(amount)}</dd></div> : null
    })}
  </dl>
}

export function PaidTender({ tender, advance, total }: { tender?: TenderAllocation; advance?: number; total?: number }) {
  if (advance && total !== undefined) return <div className="tender-paid">
    <span>Advance applied {inr(advance)}</span><span>Cash at pickup {inr(total - advance)}</span>
  </div>
  if (!tender?.upi && !tender?.card) return <span>Paid in cash</span>
  const modes = methods.filter(key => !!tender[key])
  const summary = modes.length > 1 ? 'Split payment' : tender.upi ? 'Paid by UPI' : 'Paid by card'
  return <div className="tender-paid"><span>{summary}</span><CapturedAmounts tender={tender}/></div>
}
