import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import type { Held } from '../../shared/holds'
import type { CancellationReview, KitchenCancellation } from '../../shared/kitchen'
import { ApiError, readCancellation } from '../api'
import { businessDate, time } from '../format'
import { Modal, type Close } from '../Modal'
import type { Order } from '../order'
import { useCancellation, type pendingCancellation } from './useCancellation'
import './kitchen.css'

const kot = (number: number) => 'KOT ' + String(number).padStart(4, '0')

function Review({ review }: { review: CancellationReview }) {
  const { outlet, ticket, revision, reservedUnits } = review
  const lines = ticket.amendments?.at(-1)?.lines ?? ticket.lines
  return <>
    <div className="hold-review">
      <h3>{ticket.label}</h3>
      <b>{outlet} · {kot(ticket.number)} · Revision {revision}</b>
      {lines.map((line, i) => <span key={i}>{line.quantity} × {line.name}</span>)}
      <b>Reserved units to release · {reservedUnits}</b>
    </div>
    <p>Cancel this entire unpaid order and all its amendments? This cannot be undone.</p>
    <p>Contact the kitchen immediately. Record any prepared items as waste separately.</p>
  </>
}

function Slip({ notice }: { notice: KitchenCancellation }) {
  return <div className="kitchen-slip" data-print-ticket>
    <b>{notice.outlet} · Practice</b>
    <h3>CANCEL {kot(notice.number)}</h3>
    <b>Through revision {notice.revision} · Stop all preparation</b>
    <p>{businessDate(notice.createdAt)} · {time(notice.createdAt)} IST</p>
    <small>Cancellation reference<br/>{notice.operationId}</small>
  </div>
}

function Notice({ notice, close }: { notice: KitchenCancellation; close: Close }) {
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  async function print() {
    wait(true)
    warn('')
    try {
      const current = await readCancellation(notice.operationId)
      if (current.operationId !== notice.operationId || current.outlet !== notice.outlet) throw new Error()
      window.print()
    } catch {
      warn('Printing failed. Contact the kitchen, check access and the printer queue, then reprint this reference.')
    } finally { wait(false) }
  }
  return <Modal title="Kitchen cancellation" close={busy ? undefined : close}>
    <Slip notice={notice}/>
    <p>Confirm the kitchen received this notice. Check the queue before reprinting.</p>
    {error && <p role="alert">{error}</p>}
    <button className="primary" onClick={print} disabled={busy}><Printer size={18}/>Print cancellation</button>
  </Modal>
}

type Props = { held?: Held; order: Order; close: Close; back: Close; restored: ReturnType<typeof pendingCancellation> }

export function Cancellation({ held, order, close, back, restored }: Props) {
  const { review, saved, error, busy, pending, confirm } = useCancellation(held, order, restored)
  if (saved) return <Notice notice={saved} close={close}/>
  return <Modal title="Review kitchen cancellation" close={busy || pending ? undefined : close}>
    {review && <Review review={review}/>}
    {error && <p role="alert">{error}</p>}
    {pending && <p>Check the previous cancellation before continuing. Retry uses the same order and reference.</p>}
    {!review && !pending && !error && <p role="status">Checking the latest saved ticket…</p>}
    <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={error ? close : back}>Back</button>}
      {(review || pending) && <button className="primary discard-hold" disabled={busy} onClick={confirm}>
        {pending ? 'Retry cancellation' : 'Confirm cancellation'}
      </button>}
    </div>
  </Modal>
}

function useNotice(initial: string) {
  const [number, edit] = useState(initial)
  const [key, search] = useState(initial)
  const [error, warn] = useState('')
  const [saved, show] = useState<KitchenCancellation>()
  useEffect(() => {
    if (!key) return
    let active = true
    readCancellation(key).then(notice => { if (active) show(notice) }).catch(e => {
      if (!active) return
      warn(e instanceof ApiError ? e.message : 'Could not read this cancellation. Check the connection.')
      search('')
    })
    return () => { active = false }
  }, [key])
  return { number, edit, key, search, error, warn, saved }
}

export function Cancellations({ initial, close }: { initial: string; close: Close }) {
  const { number, edit, key, search, error, warn, saved } = useNotice(initial)
  if (saved) return <Notice notice={saved} close={close}/>
  return <Modal title="Cancellations" close={close}>
    <form className="holding" onSubmit={e => { e.preventDefault(); warn(''); search(number) }}>
      <label htmlFor="cancelled-kot">KOT number at this outlet</label>
      <input id="cancelled-kot" required inputMode="numeric" pattern="[0-9]{1,10}" disabled={!!key}
        value={number} onChange={e => edit(e.target.value)} placeholder="0042"/>
      <button className="primary" disabled={!!key || !Number(number)}>Show cancellation</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </Modal>
}
