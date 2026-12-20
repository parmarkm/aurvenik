import { ArrowRight, Printer } from 'lucide-react'
import { remainingOrderLines, type ProcurementEntry } from '../../../shared/procurement'
import { supplierTerms } from '../../../shared/planning/supplierCredit'
import { materialKey } from '../../../shared/materials'
import { QuoteTerms } from '../suppliers/SupplierTerms'
import { Modal } from '../../Modal'
import { useDuty } from '../../StaffGate'
import { businessDate, money } from '../../format'
import { invoiceDay } from '../bills/billDraft'
import { materialQuantity } from '../stockAction'
import type { PurchaseDraft, PurchaseOrder } from '../purchasing'
import { sourceDraft } from './draft'
import { activeSupplier, currentStatus, label, linked, names, quoteComparison, type Document, type Props } from './model'
import { PurchaseDocument } from './PurchaseDocument'

type Handlers = {
  open: (doc: Document) => void; create: (draft: PurchaseDraft) => void
  startClose: (doc: Document) => void; cancel: () => void
}
type Detail = Handlers & { doc: Document; data: Props; manager: boolean }
type View = Detail & { today: string; status: string }

function Comparison({ doc, data, today, open, create, manager }: View) {
  if (doc.action !== 'indent') return null
  const quotes = quoteComparison(data, doc.operationId, today)
  if (!quotes.length) return <p>Link suppliers’ quotations to this indent to compare prices with tax.</p>
  const terms = supplierTerms(data.book)
  return <section className="buy-related">
    <h3>Compare quotations</h3>
    <p>Totals include tax for the same quantities.</p>
    {quotes.map(({ doc, status, eligible, total, lowest }) =>
      <div className="buy-quote" key={doc.operationId}>
        <button className="buy-link" onClick={() => open(doc)}>
          <b>{doc.supplier} · {label(doc)}</b>
          <p>{doc.reference} · {status === 'open' && !eligible ? 'supplier inactive' : status}</p>
          {eligible && <QuoteTerms terms={terms.get(materialKey(doc.supplier))} total={total}/>}
        </button>
        <div><strong>{money(total)}</strong>{lowest && <p>Lowest total</p>}</div>
        {eligible && manager && <button className="secondary" aria-label={'Create PO for ' + doc.supplier + ' ' + label(doc)}
          onClick={() => create(sourceDraft('order', doc, today, data))}>Create PO</button>}
      </div>)}
  </section>
}

function Deliveries({ data, order, status }: Pick<View, 'data' | 'status'> & { order: PurchaseOrder }) {
  const remaining = remainingOrderLines(order, data.book.bills)
  const accepted = data.book.bills.filter(row => row.orderId === order.operationId)
  return <section className="buy-related">
    <h3>Deliveries</h3>
    {remaining.map(line => {
      const item = data.book.items.find(row => row.code === line.code)
      const quantity = item ? materialQuantity(line.quantity, item.kind) : line.quantity
      return <div className="material-line" key={line.code}>
        <span>{item?.name ?? line.code}</span>
        <b>{quantity} {status === 'closed' ? 'cancelled' : 'pending'}</b>
      </div>
    })}
    {accepted.map(row => <div key={row.operationId} className="material-line">
      <button className="buy-link" disabled={!data.showBill}
        onClick={() => data.showBill?.(row)}>Invoice {row.invoiceNumber} · {businessDate(row.invoiceDate)}</button>
      <b>{money(row.total)}</b>
    </div>)}
    {!accepted.length && <p>No invoices received yet.</p>}
  </section>
}

function Origin({ doc, data, open }: View) {
  const indent = doc.action !== 'indent' && linked(data, doc.indentId)
  const quote = doc.action === 'order' && linked(data, doc.quoteId)
  const order = data.records.find((row): row is PurchaseOrder =>
    row.action === 'order' && (row.quoteId === doc.operationId || row.indentId === doc.operationId))
  const closed = data.records.find((row): row is ProcurementEntry<'close'> =>
    row.action === 'close' && row.targetId === doc.operationId)
  if (!indent && !quote && !order && !closed) return null
  return <div className="material-tools">
    {closed && <p>Closed by {closed.actor} · {businessDate(closed.createdAt)} · {closed.reason}</p>}
    {[indent, quote, order].map(row => row && <button key={row.operationId} className="buy-link" onClick={() => open(row)}>
      View {label(row)}
    </button>)}
  </div>
}

function Actions({ doc, data, manager, create, startClose, today, status }: View) {
  const canReceive = useDuty('materialReceipt')
  const open = status === 'open' || status === 'partial'
  const approved = doc.action === 'indent' || !!activeSupplier(data.records, doc.supplier)
  const name = doc.action === 'order' ? 'PO' : names[doc.action]
  return <div className="material-tools buy-actions">
    <button className="secondary" onClick={() => window.print()}><Printer size={16}/>Print {name}</button>
    {manager && (open || status === 'expired') &&
      <button className="secondary" onClick={() => startClose(doc)}>Close {name}</button>}
    {open && manager && approved && doc.action !== 'order' &&
      <button className={doc.action === 'indent' ? 'secondary' : 'primary'}
        onClick={() => create(sourceDraft('order', doc, today, data))}>
        {doc.action === 'indent' ? 'Order directly' : 'Create PO'}<ArrowRight size={16}/>
      </button>}
    {open && doc.action === 'indent' && <button className="primary"
      onClick={() => create(sourceDraft('quote', doc, today, data))}>Add quotation</button>}
    {open && approved && canReceive && doc.action === 'order' && <button className="primary"
      onClick={() => data.receive(doc)}>Receive invoice<ArrowRight size={16}/></button>}
    {open && !approved && <p className="workspace-error">This supplier is inactive. Check the supplier profile to continue.</p>}
  </div>
}

export function DocumentDetails(props: Detail) {
  const { doc, data, cancel } = props
  const today = invoiceDay(Date.now())
  const status = currentStatus(data, doc, today)
  const view = { ...props, today, status }
  return <Modal title={'View ' + names[doc.action]} close={cancel}>
    <PurchaseDocument doc={doc} data={data} status={status}/>
    <Origin {...view}/>
    <Comparison {...view}/>
    {doc.action === 'order' && <Deliveries data={data} order={doc} status={status}/>}
    <Actions {...view}/>
  </Modal>
}
