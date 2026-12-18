import { useState } from 'react'
import { ChevronRight, Plus, ReceiptText } from 'lucide-react'
import type { MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { money, businessDate } from '../../format'
import { BillDetail } from './BillSummary'
import { type Target } from './billDraft'
import { ReceiveBill } from './ReceiveBill'
import { pendingPurchaseBill } from './pending'
import { searchBills, selectBill } from './billSearch'
import './bills.css'

type Props = {
  items: MaterialItem[]; bills: MaterialBill[]; target?: Target; saved: (bill: MaterialBill) => void
}

function Entry({ bill, show }: { bill: MaterialBill; show: () => void }) {
  return <li>
    <button className="bill-row" aria-label={'View bill ' + bill.invoiceNumber + ' from ' + bill.supplier} onClick={show}>
      <span>
        <strong>{bill.supplier}</strong>
        <small>{bill.invoiceNumber} · {businessDate(bill.invoiceDate)}</small>
      </span>
      <span>
        <strong>{money(bill.total)}</strong>
        <small>{bill.lines.length} {bill.lines.length === 1 ? 'line' : 'lines'}</small>
      </span>
      <ChevronRight size={18}/>
    </button>
  </li>
}

function Register({ bills, show, query }: Pick<Props, 'bills'> & { show: (bill: MaterialBill) => void; query: string }) {
  const [text, change] = useState(query)
  const [limit, more] = useState(25)
  const rows = searchBills(bills, text)
  return <section className="bill-register workspace-card">
    <label className="workspace-label">Search purchase bills
      <input type="search" value={text} className="workspace-control" placeholder="Supplier, invoice, material, code or lot"
        onChange={event => { change(event.target.value); more(25) }}/>
    </label>
    <div className="bill-flex">
      <p>{rows.length} {rows.length === 1 ? 'bill' : 'bills'} · Tax included</p>
      <strong>{money(rows.reduce((total, bill) => total + bill.total, 0))}</strong>
    </div>
    {!rows.length && <p>{bills.length ? 'No bills match this search.' : 'Save an invoice to see the delivery and its cost here.'}</p>}
    <ul>{rows.slice(0, limit).map(bill => <Entry key={bill.operationId} bill={bill} show={() => show(bill)}/>)}</ul>
    {rows.length > limit && <button className="secondary" onClick={() => more(limit + 25)}>Show more bills</button>}
  </section>
}

type Dialog = 'new' | MaterialBill

export function Bills({ items, bills, target, saved }: Props) {
  const pending = pendingPurchaseBill()
  const [dialog, open] = useState<Dialog | undefined>(() =>
    pending || target?.action === 'new' ? 'new' : selectBill(bills, target))
  const query = target?.invoiceNumber ?? target?.search ?? target?.item ?? target?.supplier ?? ''
  const close = () => open(undefined)
  const record = (bill: MaterialBill) => {
    open(bill)
    saved(bill)
  }
  return <section className="bill-panel workspace-stack" aria-label="Purchase bills">
    <header className="bill-flex">
      <h2>Purchase bills</h2>
      <button className="primary" onClick={() => open('new')}>
        {pending ? <><ReceiptText size={18}/>Review pending bill</> : <><Plus size={18}/>New purchase bill</>}
      </button>
    </header>
    {target?.action === 'print' && !selectBill(bills, target) &&
      <p className="workspace-error" role="alert">Choose one matching supplier invoice to preview before printing.</p>}
    <Register bills={bills} show={open} query={query}/>
    {dialog === 'new' && <ReceiveBill items={items} saved={record} target={target?.action === 'new' ? target : undefined} close={close}/>}
    {dialog && dialog !== 'new' && <BillDetail bill={dialog} close={close}/>}
  </section>
}
