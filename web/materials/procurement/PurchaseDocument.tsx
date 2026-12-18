import { billTotals } from '../../../shared/materialBills'
import { materialKey } from '../../../shared/materials'
import { latestSuppliers } from '../../../shared/procurement'
import { receiptInfo } from '../../../shared/settings'
import { ReceiptFooter, ReceiptHeader } from '../../ReceiptBrand'
import { businessDate, money } from '../../format'
import { rate } from '../bills/billDraft'
import { materialQuantity } from '../stockAction'
import { label, linked, names, type Document, type Proposal, type Props } from './model'
import '../../branding/invoice.css'

type Sheet = { doc: Proposal | Document; data: Props; status?: string }

function SupplierInfo({ doc, data }: Sheet) {
  if (doc.action === 'indent') return null
  const history = 'number' in doc ? data.records.filter(row => row.number < doc.number) : data.records
  const supplier = latestSuppliers(history).find(row => materialKey(row.supplier) === materialKey(doc.supplier))
  return <div>
    <strong>{doc.supplier}</strong>
    {supplier?.address && <p>{supplier.address}</p>}
    {supplier?.gstin && <p>GSTIN {supplier.gstin}</p>}
    {doc.action === 'quote' && <p>Ref. {doc.reference} · {businessDate(doc.date)}</p>}
  </div>
}

function DocumentHeader({ doc, status, data }: Sheet) {
  const saved = 'number' in doc
  const required = doc.action !== 'quote' && doc.neededBy
  const expiry = doc.action === 'quote' && doc.validUntil
  const indent = doc.action !== 'indent' && linked(data, doc.indentId)
  const quote = doc.action === 'order' && linked(data, doc.quoteId)
  return <div className="buy-heading">
    <div>
      <h3>{saved ? label(doc) + ' · ' : ''}{names[doc.action]}</h3>
      {saved && <p>{businessDate(doc.createdAt)} · {doc.actor}{status && ' · ' + status}</p>}
      {required && <p>Needed by {businessDate(required)}</p>}
      {expiry && <p>Valid until {businessDate(expiry)}</p>}
      {indent && <p>Indent {label(indent)}</p>}
      {quote && quote.action === 'quote' && <p>Quotation {label(quote)} · {quote.reference}</p>}
    </div>
    <SupplierInfo data={data} doc={doc}/>
  </div>
}

function Rows({ doc, data }: Sheet) {
  const materials = new Map(data.book.items.map(item => [item.code, item]))
  return <ol>{doc.lines.map(line => {
    const item = materials.get(line.code)
    const priced = 'amount' in line
    return <li key={line.code}>
      <div>
        <b>{item?.name ?? line.code}</b>
        {item && <p>{line.code}{item.hsn && ' · HSN ' + item.hsn}{priced && ' · ' + rate(line, item.kind)}</p>}
      </div>
      <div>
        <b>{item ? materialQuantity(line.quantity, item.kind) : line.quantity}</b>
        {priced && <p>{money(line.amount)} + {money(line.tax)} tax</p>}
      </div>
    </li>
  })}</ol>
}

function Totals({ doc }: Sheet) {
  if (doc.action === 'indent') return null
  const { subtotal, tax, total } = billTotals(doc.lines)
  return <dl className="buy-totals">
    <div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>
    <div><dt>Tax</dt><dd>{money(tax)}</dd></div>
    <div><dt>Total</dt><dd>{money(total)}</dd></div>
  </dl>
}

export function PurchaseDocument(props: Sheet) {
  const { doc, data } = props
  const saved = 'number' in doc
  return <article className="buy-document" data-print-invoice={saved ? '' : undefined}>
    {saved && data.settings && <div className="buy-print"><ReceiptHeader info={receiptInfo(data.settings)}/></div>}
    <DocumentHeader {...props}/>
    <Rows {...props}/>
    <Totals {...props}/>
    {doc.notes && <p>Notes · {doc.notes}</p>}
    {saved && <div className="buy-print"><ReceiptFooter/></div>}
  </article>
}
