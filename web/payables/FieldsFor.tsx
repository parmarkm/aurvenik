import { useState } from 'react'
import { deliveries, type PayableBook } from '../../shared/payables'
import { formatQuantity } from '../../shared/supply'
import { Amount, Choice, Facts, Input } from './fields'
import { MappingFields } from './Mapping'
import { sameName, type Intent } from './navigation'
import { Payments } from './Payments'
import { sources } from './sources'

type Props = { book: PayableBook; intent: Intent }

function Accrue({ book, intent }: Props) {
  const items = deliveries(book).filter(d => !d.accrued && d.unposted > 0)
  const matches = items.filter(d => intent.receiptId ? d.receiptId === intent.receiptId :
    intent.reference && sameName(intent.reference, d.reference))
  const [id, select] = useState(matches.length === 1 ? matches[0].receiptId : undefined)
  const lot = items.find(r => r.receiptId === id)
  return <>
    <Choice name="receiptId" label="Delivery lot" initial={id} select={select}>
      {items.map(d => <option value={d.receiptId} key={d.receiptId}>
        {d.reference} · {d.supplier} · {d.lot} · {d.code} · {book.sites.find(s => s.id === d.siteId)?.code}
      </option>)}
    </Choice>
    {!lot && intent.reference && <p role="alert">Choose a unique eligible delivery for {intent.reference}.</p>}
    {!items.length && <p>There are no eligible deliveries.</p>}
    {lot && <Facts items={{ Received: lot.date, Accepted: formatQuantity(lot.accepted, lot.kind),
      'To accrue': formatQuantity(lot.unposted, lot.kind) }}/>}
    <Amount label="Provisional value (₹)" paise={intent.paise}/>
    <p>Record the value of the unposted quantity once. Later invoices clear this accrual.</p>
  </>
}

export function FieldsFor({ book, intent }: Props) {
  if (intent.action === 'setup') return <MappingFields books={book.books}/>
  if (intent.action === 'accrue') return <Accrue book={book} intent={intent}/>
  if (intent.action !== 'advance') return <Payments book={book} intent={intent}/>
  const names = sources(book).directory.filter(r => r.active).map(r => r.supplier).sort()
  if (!names.length) return <p>Set up an active supplier under Purchasing first.</p>
  return <div className="ap-columns">
    <Choice label="Supplier" name="supplier" initial={names.find(name => sameName(name, intent.supplier ?? ''))}>
      {names.map(name => <option key={name}>{name}</option>)}
    </Choice>
    <Amount paise={intent.paise}/>
    <Input label="Reference" name="reference" max={64}/>
  </div>
}
