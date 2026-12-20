import { useState } from 'react'
import { advances, type PayableBook, type PayableRow } from '../../shared/payables'
import { formatQuantity, fromLegacy } from '../../shared/supply'
import { inr } from '../rupee'
import { Amount, Choice, Destination, Input } from './fields'
import { PostBill, InvoiceFacts } from './Invoice'
import { draft, sameName, type Intent } from './navigation'
import { invoiceOptions, lineLabel, selectLine } from './sources'
import { TaxFields } from './TaxFields'

type Props = { book: PayableBook; intent: Intent }
type Selection = Props & { row: PayableRow }

function LineItem({ book, row, intent }: Selection) {
  const [receiptId, choose] = useState(selectLine(row, intent)?.receiptId)
  const selected = row.bill.lines.find(l => l.receiptId === receiptId)
  const position = row.taxes.find(t => t.receiptId === receiptId)
  return <>
    <Choice label="Invoice line" name="receiptId" initial={receiptId} select={choose}>
      {row.bill.lines.map((l, i) => <option key={l.receiptId} value={l.receiptId}>{i + 1}. {lineLabel(l)}</option>)}
    </Choice>
    {!selected && intent.line && <p role="alert">Check the requested line against this invoice.</p>}
    {selected && intent.action === 'return' && <div className="ap-columns" key={receiptId}>
      <p>Unheld stock · {formatQuantity(fromLegacy(book.returnable[selected.receiptId] ?? 0, selected.kind), selected.kind)}.
        The return must also fit the remaining invoice allocation.</p>
      <Input label="Quantity to return" name="quantity" placeholder={selected.kind === 'ingredient' ? '500 g' : '5 units'}/>
      <Input label="Credit reference" name="reference" max={64}/><Destination/>
    </div>}
    {selected && draft(intent) && intent.action !== 'return' && (position
      ? <TaxFields key={receiptId} action={intent.action} credit={position.credit} book={book} bill={row.bill}/>
      : <p role="alert">This line has no input tax record. Choose another line.</p>)}
  </>
}

function Apply({ row, book, intent }: Selection) {
  const remaining = advances(book).filter(a => a.remaining > 0 && sameName(a.supplier, row.bill.supplier))
  return <Choice label="Available advance" name="advanceId" initial={intent.advanceId}
    prompt={remaining.length ? 'Choose advance' : 'No unused advances for this supplier'}>
    {remaining.map(a => <option key={a.advanceId} value={a.advanceId}>
      {a.reference} · {a.date} · {inr(a.remaining)}
    </option>)}
  </Choice>
}

function Change(props: Selection) {
  const { book, row, intent } = props
  if (intent.action === 'postBill') return <PostBill book={book} bill={row.bill} due={row.dueDate}/>
  if (intent.action === 'return' || intent.action.endsWith('ITC')) return <LineItem {...props}/>
  const note = intent.action === 'credit' || intent.action === 'debit'
  return <>
    {note && <p>Price only. GST and physical quantities stay unchanged. For a physical return use Return goods.</p>}
    <div className="ap-columns">
      {intent.action === 'applyAdvance' && <Apply {...props}/>}
      <Amount paise={intent.paise}/>
      <Input label="Reference" name="reference" max={64}/>
      {note && <Destination/>}
    </div>
  </>
}

export function Payments({ book, intent }: Props) {
  const { list, selected } = invoiceOptions(book, intent)
  const [id, choose] = useState(selected?.bill.operationId)
  const row = list.find(r => r.bill.operationId === id)
  return <>
    <Choice label="Supplier invoice" name="billId" initial={id} select={choose}>
      {list.map(({ bill: b }) => <option key={b.operationId} value={b.operationId}>
        {b.supplier} · {b.invoiceNumber} · {b.invoiceDate} · {inr(b.total)}
      </option>)}
    </Choice>
    {!row && intent.invoiceNumber && <p role="alert">Check {intent.invoiceNumber}. Choose the exact supplier invoice.</p>}
    {!list.length && <p>{intent.action === 'postBill' ? 'No new supplier invoices.' : 'Post the supplier invoice first.'}</p>}
    {row && <><InvoiceFacts row={row}/><Change key={id} book={book} row={row}
      intent={row === selected || intent.advanceId ? intent : { action: intent.action }}/></>}
  </>
}
