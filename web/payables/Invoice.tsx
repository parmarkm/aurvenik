import { useState } from 'react'
import type { PayableBook, PayableRow } from '../../shared/payables'
import { inr } from '../rupee'
import { Choice, Destination, Evidence, Facts, Input } from './fields'
import type { Bill } from './navigation'
import { lineLabel, terms } from './sources'

type Props = { book: PayableBook; bill: Bill }

function ReceivingSite({ book, bill }: Props) {
  const [id, select] = useState(bill.siteId ?? '')
  const registration = book.registrations.find(r => r.siteId === id && r.from <= bill.invoiceDate && r.through >= bill.invoiceDate)
  return <>
    <Choice label="Recipient site" name="siteId" initial={bill.siteId} select={select}>
      {book.sites.filter(s => !bill.siteId || bill.siteId === s.id).map(site =>
        <option key={site.id} value={site.id}>{site.code} · {site.location}</option>)}
    </Choice>
    <p>{!id ? 'Confirm the recipient site for this shared-stock invoice.' :
      registration ? 'Recipient · ' + (registration.gstin || 'Unregistered') : 'No registration for this date. Check General.'}</p>
  </>
}

export function BillLines({ book, bill }: Props) {
  const original = book.supply.find(s => s.operationId === bill.operationId)?.change
  return <ul className="books-list">{bill.lines.map((line, i) => {
    const source = original?.action === 'invoice' && original.lines.find(v => v.receiptId === line.receiptId)
    return <li key={line.receiptId}>
      <div><strong>{i + 1}. {lineLabel(line)}</strong>
        <p>Net {inr(line.amount)} · Tax {inr(line.tax)}{line.hsn && ' · HSN ' + line.hsn}</p>
        {source ? <p>CGST {inr(source.cgst)} · SGST {inr(source.sgst)} · IGST {inr(source.igst)} · Cess {inr(source.cess)}</p>
          : <p>Shared receipt · component split unavailable from Inventory</p>}
      </div>
      <strong>{inr(line.amount + line.tax)}</strong>
    </li>
  })}</ul>
}

export function PurchaseCheck({ book, bill }: Props) {
  const checks = book.checks.filter(c => c.document.flow === 'purchase' && c.document.date === bill.invoiceDate)
  return <Choice label="Saved purchase check" name="checkId" optional prompt="No check selected">
    {checks.map(c => <option value={c.id} key={c.id}>
      #{c.revision} · {c.document.counterparty} · {c.document.reference} · {c.result.site.code}
    </option>)}
  </Choice>
}

export function PostBill({ book, bill, due }: Props & { due?: string }) {
  const { days, gstin } = terms(book, bill)
  return <>
    <BillLines book={book} bill={bill}/>
    <div className="ap-columns">
      <ReceivingSite book={book} bill={bill}/>
      <Input label="Supplier GSTIN" name="supplierGstin" initial={gstin} max={15} optional/>
      <Input label="Payment due" name="due" initial={due} type="date"/>
      <Destination/>
      <PurchaseCheck book={book} bill={bill}/>
      <Evidence/>
    </div>
    <p>{days == null ? 'Verify the payment terms.' : 'Supplier terms · ' + days + ' days. Confirm the due date.'}
      {' '}Verify the invoice before posting. Tax stays under review. Stock is already recorded.</p>
  </>
}

export function InvoiceFacts({ row }: { row: PayableRow }) {
  return <Facts items={{
    Invoice: row.bill.invoiceNumber, Supplier: row.bill.supplier, Date: row.bill.invoiceDate,
    Gross: inr(row.bill.total), [row.posted ? 'Outstanding' : 'Operational due']: inr(row.due),
    'Supplier credit': row.credit ? inr(row.credit) : undefined,
  }}/>
}
