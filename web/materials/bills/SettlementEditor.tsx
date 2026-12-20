import { useState, type FormEvent } from 'react'
import { availableCredit, returnableQuantity, type SettlementInput } from '../../../shared/materialSettlement'
import { businessDate, money } from '../../format'
import { newId } from '../../operation'
import { materialQuantity } from '../stockAction'
import { lotName, reviewSettlement, titles, type Context, type Draft } from './settlementDraft'

type Props = Context & {
  draft: Draft; edit: (draft: Draft) => void; today: string; check: (input: SettlementInput) => void; cancel: () => void
}

function References({ account, draft, edit, today }: Props) {
  return <div className="bill-trace">
    <label className="workspace-label">
      {draft.action === 'payment' ? 'Payment reference' : 'Credit note number'}
      <input className="workspace-control" required autoComplete="off" maxLength={64} value={draft.reference}
        onChange={e => edit({ ...draft, reference: e.target.value })}/>
    </label>
    <label className="workspace-label">Date
      <input className="workspace-control" required type="date" value={draft.date} min={account.bill.invoiceDate}
        max={today} onChange={e => edit({ ...draft, date: e.target.value })}/>
    </label>
  </div>
}

function ReturnLine({ account: { bill }, view, draft, edit }: Props) {
  const selected = bill.lines.find(line => line.receiptId === draft.receiptId)
  return <>
    <label className="workspace-label">Invoice line
      <select className="workspace-control" value={draft.receiptId} required
        onChange={e => edit({ ...draft, receiptId: e.target.value, quantity: '' })}>
        {!draft.receiptId && <option value="">Choose the matching invoice line</option>}
        {bill.lines.map(line => <option key={line.receiptId} value={line.receiptId}
          disabled={!returnableQuantity(view, line.receiptId)}>{lotName(line)}</option>)}
      </select>
    </label>
    <label className="workspace-label">Quantity to return ({selected?.kind === 'ingredient' ? 'g' : 'units'})
      <input className="workspace-control" required inputMode="numeric" value={draft.quantity}
        onChange={e => edit({ ...draft, quantity: e.target.value })}/>
    </label>
    {selected && <p>{materialQuantity(returnableQuantity(view, draft.receiptId), selected.kind)} returnable.
      {' '}Credit includes tax and is capped at the remaining invoice value. For multiple lines, use a unique suffix per line.</p>}
  </>
}

function Amount({ account: { bill, entries, balance }, draft, edit }: Props) {
  const payment = draft.action === 'payment'
  return <>
    <label className="workspace-label">Amount (₹)
      <input className="workspace-control" required inputMode="decimal" value={draft.amount}
        onChange={e => edit({ ...draft, amount: e.target.value })}/>
    </label>
    <p>{payment ? money(balance.due) + ' due. Record a payment already made to the supplier.' :
      'Credit up to ' + money(availableCredit(bill, entries)) + ' including tax. Stock stays unchanged.'}</p>
  </>
}

export function SettlementEditor(props: Props) {
  const { account: { bill }, draft, edit, today, check, cancel } = props
  const [error, warn] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    const result = reviewSettlement(props, draft, newId(), today)
    if (typeof result === 'string') return warn(result)
    check(result)
  }
  return <form className="bill-editor bill-settlement workspace-stack" onSubmit={submit}>
    <strong>{bill.supplier} · {bill.invoiceNumber} · {businessDate(bill.invoiceDate)}</strong>
    <References {...props}/>
    {draft.action === 'return' ? <ReturnLine {...props}/> : <Amount {...props}/>}
    <label className="workspace-label">{draft.action === 'payment' ? 'Note (optional)' : 'Reason'}
      <input className="workspace-control" required={draft.action !== 'payment'} maxLength={200} value={draft.reason}
        onChange={e => edit({ ...draft, reason: e.target.value })}/>
    </label>
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <div className="actions">
      <button className="secondary" type="button" onClick={cancel}>Cancel</button>
      <button className="primary">Review {titles[draft.action].toLowerCase()}</button>
    </div>
  </form>
}
