import { useState } from 'react'
import type { MaterialBill } from '../../shared/materialBills'
import { businessDate, money } from '../format'
import { BillDetail } from './bills/BillSummary'
import { rate } from './bills/billDraft'
import { materialQuantity } from './stockAction'
import type { StockLot, StockRow } from './stockBook'

function Delivery({ lot, inspect }: { lot: StockLot; inspect: () => void }) {
  const { bill, line, expired, remaining, value } = lot
  const format = (n: number) => materialQuantity(n, line.kind)
  return <li className="stock-lot">
    <div>
      <button className="stock-link" onClick={inspect}>{bill.supplier} · {bill.invoiceNumber}</button>
      <p>{businessDate(bill.receivedAt)} · {line.lot ? 'Lot ' + line.lot : 'No lot number'}</p>
      {line.expiry && <p data-alert={expired && !!remaining}>{expired ? 'Expired ' : 'Expires '}{businessDate(line.expiry)}</p>}
    </div>
    <div>
      <strong>{format(line.quantity)} received</strong>
      <p>{money(line.amount)} · {rate(line, line.kind)}</p>
      {!!line.priorDeficit && <p>{format(line.priorDeficit)} offset a previous shortfall</p>}
    </div>
    <div><strong>{format(remaining)} left</strong><p>{money(value)}</p></div>
  </li>
}

export function StockLots({ lots, row, siteQuantity = 0 }: { lots: StockLot[]; row: StockRow; siteQuantity?: number }) {
  const [bill, show] = useState<MaterialBill>()
  const [limit, more] = useState(5)
  const total = lots.reduce((sum, lot) => sum + lot.value, 0)
  const priced = lots.reduce((sum, lot) => sum + lot.remaining, 0)
  const unpriced = Math.round(((row.balance?.onHand ?? 0) - priced - siteQuantity) * 1000) / 1000
  return <section className="workspace-card stock-lots">
    <div className="material-line"><h3>Supplier lots</h3><strong>{siteQuantity > 0 ? 'Immediate bills · ' : ''}{money(total)} on hand before tax</strong></div>
    <p>Includes held and expired quantities. Production uses the earliest expiry first.</p>
    {unpriced > 0 && <p>{materialQuantity(unpriced, row.item.kind)} on hand without a purchase price.</p>}
    {siteQuantity > 0 && <p>{materialQuantity(siteQuantity, row.item.kind)} in site lots. See Site stock for billing.
      This value covers immediate bills only.</p>}
    {!lots.length && !siteQuantity && <p>No purchase bills for this material.</p>}
    <ul>{lots.slice(0, limit).map(lot =>
      <Delivery lot={lot} key={lot.line.receiptId} inspect={() => show(lot.bill)}/>)}</ul>
    {lots.length > limit && <button className="secondary" onClick={() => more(limit + 10)}>Show more lots</button>}
    {bill && <BillDetail bill={bill} close={() => show(undefined)}/>}
  </section>
}
