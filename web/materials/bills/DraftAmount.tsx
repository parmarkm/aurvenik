import { money } from '../../format'
import { scaled, type Line } from './billDraft'

export function DraftAmount({ lines }: { lines: Line[] }) {
  let total = 0
  for (const line of lines) {
    const amount = scaled(line.amount, 2)
    const tax = line.tax.trim() ? scaled(line.tax, 2) : 0
    if (!Number.isSafeInteger(amount + tax) || amount <= 0 || !Number.isSafeInteger(total + amount + tax)) return null
    total += amount + tax
  }
  return <div className="bill-flex workspace-status">
    <span>Invoice total with tax</span><strong>{money(total)}</strong>
  </div>
}
