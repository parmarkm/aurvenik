import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { billTotals } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import { procurementStatus, type ProcurementEntry } from '../../../shared/procurement'
import { businessDate, money } from '../../format'
import type { BillAccount } from '../bills/accounts'
import { BillAccountDialog } from '../bills/BillAccountDialog'
import type { ProfileProps } from './SupplierProfile'
import '../bills/bills.css'

type HistoryProps = Pick<ProfileProps, 'row' | 'book' | 'records' | 'showPurchase' | 'refresh'>
type Document = ProcurementEntry<'quote' | 'order'>

function Invoice({ account: { bill, balance }, open }: { account: BillAccount; open: (id: string) => void }) {
  const status = balance.due ? money(balance.due) + ' due' : balance.credit ? money(balance.credit) + ' credit' : 'Settled'
  return <li>
    <button className="bill-row" onClick={() => open(bill.operationId)}>
      <span><strong>{bill.invoiceNumber}</strong><small>{businessDate(bill.invoiceDate)}</small></span>
      <span><strong>{money(bill.total)}</strong><small>{status}</small></span>
      <ChevronRight size={18}/>
    </button>
  </li>
}

function Purchase({ document, context }: { document: Document; context: HistoryProps }) {
  const { records, showPurchase, book } = context
  const status = procurementStatus(document, records, book.bills)
  const label = document.action === 'quote' ? 'Quote ' + document.reference : 'PO-' + document.number
  const date = document.action === 'quote' ? document.date : document.createdAt
  return <li>
    <button className="bill-row" onClick={() => showPurchase?.(document.operationId)}>
      <span><strong>{label}</strong><small>{businessDate(date)}</small></span>
      <span><strong>{money(billTotals(document.lines).total)}</strong><small>{status}</small></span>
      <ChevronRight size={18}/>
    </button>
  </li>
}

export function SupplierHistory(props: HistoryProps) {
  const { row, book, refresh, records, showPurchase } = props
  const [purchasing, toggle] = useState(false)
  const [id, open] = useState<string>()
  const [limit, more] = useState(20)
  const purchases = records.filter((doc): doc is Document =>
    (doc.action === 'order' || doc.action === 'quote') && materialKey(doc.supplier) === row.key)
  const account = row.accounts.find(entry => entry.bill.operationId === id)
  const count = purchasing ? purchases.length : row.accounts.length
  return <section className="workspace-card workspace-stack bill-register" aria-label="Supplier history">
    <div className="material-line">
      <h3>Purchase history</h3>
      {showPurchase && <div className="material-tools">
        <button className="secondary" aria-pressed={!purchasing} onClick={() => toggle(false)}>Bills ({row.accounts.length})</button>
        <button className="secondary" aria-pressed={purchasing} onClick={() => toggle(true)}>Quotes &amp; orders ({purchases.length})</button>
      </div>}
    </div>
    {count ? <ul>{purchasing ?
      purchases.slice(0, limit).map(doc => <Purchase key={doc.operationId} document={doc} context={props}/>) :
      row.accounts.slice(0, limit).map(entry => <Invoice key={entry.bill.operationId} account={entry} open={open}/>)}</ul> :
      <p>{purchasing ? 'No quotes or purchase orders yet.' : 'No purchase bills yet.'}</p>}
    {count > limit && <button className="secondary" onClick={() => more(limit + 20)}>Show more</button>}
    {account && <BillAccountDialog account={account} view={book.view} close={() => open(undefined)} refresh={refresh}/>}
  </section>
}
