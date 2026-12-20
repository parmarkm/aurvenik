import type { ReactNode } from 'react'
import { Printer } from 'lucide-react'
import { billTotals, type BillInput, type MaterialBill } from '../../../shared/materialBills'
import type { MaterialItem } from '../../../shared/materialCatalog'
import { businessDate, money, time } from '../../format'
import { Modal } from '../../Modal'
import { rate } from './billDraft'
import '../../branding/invoice.css'

type Entry = BillInput['lines'][number] & Partial<Pick<MaterialItem, 'kind' | 'name' | 'hsn' | 'gtin'>>

function LineSummary({ line }: { line: Entry }) {
  const unit = line.kind === 'ingredient' ? 'g' : 'units'
  return <li>
    <div className="bill-flex">
      <strong>{line.name ?? line.code}</strong>
      <strong>{money(line.amount + line.tax)}</strong>
    </div>
    <p>{line.name && line.code + ' · '}{line.quantity.toLocaleString('en-IN')} {line.kind ? unit : 'base units'}
      {line.kind && ' · ' + rate(line, line.kind) + ' before tax'}</p>
    {(line.hsn || line.gtin) && <p>{[line.hsn && 'HSN ' + line.hsn, line.gtin && 'GTIN ' + line.gtin].filter(Boolean).join(' · ')}</p>}
    {(line.lot || line.expiry) && <p>{[line.lot && 'Lot ' + line.lot, line.expiry && 'Expires ' + businessDate(line.expiry)].filter(Boolean).join(' · ')}</p>}
    <p>{money(line.amount)} + {money(line.tax)} tax</p>
  </li>
}

export function BillSummary({ bill, items }: { bill: BillInput | MaterialBill; items?: MaterialItem[] }) {
  const { subtotal, tax, total } = billTotals(bill.lines)
  const posted = 'receivedBy' in bill
  return <section className="bill-summary" data-print-invoice={posted ? '' : undefined}>
    <div className="bill-flex">
      <h3>{bill.supplier}</h3>
      <b>{bill.invoiceNumber}</b>
    </div>
    <p>Supplier invoice · {businessDate(bill.invoiceDate)}</p>
    {posted && <p>{bill.matched ? 'Matched' : 'Received'} by {bill.receivedBy}
      {' · '}{businessDate(bill.receivedAt)} · {time(bill.receivedAt)} IST</p>}
    <ol>{bill.lines.map((line, i) =>
      <LineSummary key={i} line={{ ...items?.find(item => item.code === line.code), ...line }}/>)}</ol>
    <dl>
      <div className="bill-flex"><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
      <div className="bill-flex"><dt>Tax</dt><dd>{money(tax)}</dd></div>
      <div className="bill-flex"><dt>Invoice total</dt><dd>{money(total)}</dd></div>
    </dl>
    {posted && bill.varianceAccepted && <p>PO price or tax variance verified · {bill.receivedBy}</p>}
    {posted && <small>{bill.matched ? 'Matched to existing deliveries' : 'Goods received'} · Internal purchase record</small>}
  </section>
}

export function BillDetail({ bill, close, children }: { bill: MaterialBill; close: () => void; children?: ReactNode }) {
  return <Modal title="Purchase bill" close={close}>
    <BillSummary bill={bill}/>
    {children}
    <div className="actions">
      <button className="secondary" onClick={() => window.print()}><Printer size={17}/>Print bill</button>
      <button className="primary" onClick={close}>Done</button>
    </div>
  </Modal>
}
