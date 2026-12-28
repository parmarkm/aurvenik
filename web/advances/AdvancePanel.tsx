import { useState, type FormEvent } from 'react'
import { advanceDraft, type advancePrompt, type AdvanceDraft, type AdvanceBooking, type AdvanceReview, type AdvanceView } from '../../shared/advances'
import { parsePaise } from '../../shared/books/posting'
import { time, businessDate } from '../format'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { inr } from '../rupee'
import { useAdvance, useAdvanceList } from './useAdvance'

export type AdvanceIntent = NonNullable<ReturnType<typeof advancePrompt>>

function AmountReview({ review }: { review: AdvanceReview }) {
  return <div className="workspace-stack" aria-label="Advance review">
    <p>Pre-order B{review.revision} · {review.draft.method.toUpperCase()}</p>
    <p>Current estimate {inr(review.total)} · Previously received {inr(review.received)}</p>
    <p>Receive <strong>{inr(review.draft.amount)}</strong> · Remaining {inr(review.remaining)}</p>
    <p>Check that payment has been received before confirming.</p>
  </div>
}

function History({ bookings, receipts, refunded }: AdvanceView) {
  if (!receipts.length) return null
  return <details className="workspace-card">
    <summary className="workspace-disclosure">Advance history</summary>
    <ul className="books-list">{receipts.toReversed().map(receipt => {
      const status = bookings.find(row => row.id === receipt.booking)?.status
      return <li key={receipt.id}>
        <div><strong>Pre-order B{receipt.revision} · {inr(receipt.amount)}</strong>
          <p>{receipt.method.toUpperCase()} · {businessDate(receipt.at)} · {time(receipt.at)} IST · {receipt.actor}</p></div>
        {status !== 'open' && <span>{status === 'applied' ? 'Applied' : refunded?.includes(receipt.id) ? 'Refunded' : 'Refund due'}</span>}
      </li>
    })}</ul>
  </details>
}

function BookingSelect({ open, value }: { open: AdvanceBooking[]; value: string }) {
  return <label className="workspace-label">Pre-order
    <select className="workspace-control" name="booking" defaultValue={value} required>
      <option value="">Choose an open pre-order</option>
      {open.map(row => <option key={row.id} value={row.id}>
        B{row.revision} · {businessDate(row.readyAt)} {time(row.readyAt)} · {row.timing === 'booking' ? 'On booking' : 'Before pickup'} · {inr(row.received)} received
      </option>)}
    </select>
  </label>
}

function AmountFields({ amount, method }: { amount?: number; method?: AdvanceDraft['method'] }) {
  return <>
    <label className="workspace-label">Amount (₹)
      <input className="workspace-control" name="amount" inputMode="decimal" maxLength={18} required
        defaultValue={amount === undefined ? '' : (amount / 100).toFixed(2)}/>
    </label>
    <label className="workspace-label">Method
      <select className="workspace-control" name="method" defaultValue={method ?? 'cash'}>
        <option value="cash">Cash</option><option value="upi">UPI</option><option value="card">Card</option>
      </select>
    </label>
  </>
}

function Form({ intent, bookings, busy, submit, previous }: {
  intent: AdvanceIntent; bookings: AdvanceBooking[]; busy: boolean; submit: (form: FormData) => void; previous?: AdvanceDraft
}) {
  const open = bookings.filter(row => row.status === 'open')
  const selected = intent.action === 'receive' ? open.find(row => row.revision === intent.revision) : undefined
  const amount = previous?.amount ?? (intent.action === 'receive' ? intent.amount : undefined)
  if (!open.length) return <p>No open pre-orders with advance terms. The Owner can schedule one in Books → Billing.</p>
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submit(new FormData(event.currentTarget))
  }
  return <form className="workspace-stack" onSubmit={send}>
    {intent.action === 'receive' && !selected && <p role="alert">That pre-order is unavailable. Check its number and terms.</p>}
    <BookingSelect open={open} value={previous?.booking ?? selected?.id ?? ''}/>
    <AmountFields amount={amount} method={previous?.method}/>
    <button className="primary" disabled={busy}>{busy ? 'Checking…' : 'Review advance'}</button>
  </form>
}

function usePanel() {
  const list = useAdvanceList()
  const [notice, show] = useState('')
  const [previous, remember] = useState<AdvanceDraft>()
  const approval = useAdvance(receipt => {
    remember(undefined)
    show('Recorded ' + inr(receipt.amount) + ' for pre-order B' + receipt.revision)
    void list.reload()
  })
  function submit(form: FormData) {
    show('')
    const input = advanceDraft.safeParse({
      id: newId(), booking: form.get('booking'), method: form.get('method'), amount: parsePaise(String(form.get('amount') ?? '')),
    })
    if (!input.success) return show('Choose a pre-order and enter a positive amount with up to two decimal places.')
    remember(input.data)
    void approval.preview(input.data)
  }
  return { list, notice, previous, approval, submit }
}

export function AdvancePanel({ intent, close }: { intent: AdvanceIntent; close: () => void }) {
  const { list, notice, previous, approval, submit } = usePanel()
  const { busy, error, pending, review } = approval
  return <Modal title="Pre-order advances" close={busy || pending ? undefined : close}>
    {notice && <p role="status">{notice}</p>}
    {(error || list.error) && <p role="alert">{error || list.error}</p>}
    {pending && !busy && <p>Confirmation pending · {inr(pending.amount)} by {pending.method.toUpperCase()}. Retry before collecting again.</p>}
    {review && <AmountReview review={review}/>}
    {pending || review ? <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={approval.edit}>Edit advance</button>}
      <button className="primary" disabled={busy} onClick={approval.confirm}>
        {busy ? 'Saving…' : pending ? 'Retry advance' : 'Confirm advance received'}
      </button>
    </div> : list.view && <Form intent={intent} bookings={list.view.bookings} busy={busy} submit={submit} previous={previous}/>}
    {list.view && <History {...list.view}/>}
  </Modal>
}
