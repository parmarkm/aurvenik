import type { BillDocument } from '../../shared/billing'
import { businessDate } from '../format'
import { inr } from '../rupee'
import { PaidTender } from '../tender/PaidTender'

function Terms({ bill, preview }: { bill: BillDocument; preview: boolean }) {
  if (bill.kind === 'credit') {
    return bill.order.settlement === 'cash' ? 'Refund due · No cash returned' : 'Credit against original invoice'
  }
  if (bill.advance === bill.totals.payable) return 'Paid by advance'
  if (bill.advance && bill.order.settlement === 'cash') return preview ? 'Balance on issue' : 'Paid'
  if (bill.order.settlement === 'cash') return preview && !bill.order.receipt ? 'Cash on issue' : 'Paid in cash'
  return 'On account · Due ' + businessDate(bill.due)
}

function Amount({ label, paise }: { label: string; paise: number }) {
  return <div><dt>{label}</dt><dd>{inr(paise)}</dd></div>
}

export function Totals({ bill, preview }: { bill: BillDocument; preview: boolean }) {
  const { totals } = bill
  return <div className="fiscal-totals">
    <div>
      {bill.tender ? <PaidTender tender={bill.tender}/> : <b><Terms bill={bill} preview={preview}/></b>}
      <span>Reverse charge · {bill.result.lines.some(line => line.rule.rule.reverse) ? 'Yes' : 'No'}</span>
    </div>
    <dl>
      <Amount label="Value before tax" paise={totals.base}/>
      {Object.entries(totals.tax).map(([name, value]) => value > 0 &&
        <Amount key={name} label={name.toUpperCase()} paise={value}/>)}
      {totals.rounding !== 0 && <Amount label="Rounding" paise={totals.rounding}/>}
      <Amount label="Total" paise={totals.payable}/>
      {!!bill.advance && <Amount label="Advance applied" paise={bill.advance}/>}
      {!!bill.advance && <Amount label={bill.order.settlement === 'credit' || preview ? 'Balance due' : 'Cash at pickup'}
        paise={totals.payable - bill.advance}/>}
    </dl>
  </div>
}
