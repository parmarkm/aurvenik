import { useEffect, useState } from 'react'
import { Printer } from 'lucide-react'
import type { KitchenTicket } from '../../shared/kitchen'
import { ApiError, getTicket } from '../api'
import { receiptNumber, time } from '../format'
import { Modal, type Close } from '../Modal'
import './kitchen.css'

function Paper({ ticket, selected }: { ticket: KitchenTicket; selected?: number }) {
  const { number, service, label, amendments } = ticket
  const change = amendments?.find(row => row.revision === selected)
  const { lines, createdAt } = change ?? ticket
  const date = new Date(createdAt).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
  })
  return <div className="kitchen-slip" data-print-ticket>
    <div><b>KOT {receiptNumber(number)}</b><b>{service}</b></div>
    <h3>{label}</h3>
    <p>{date} · {time(createdAt)} IST</p>
    {change ? <>
      <b>Amendment {change.revision} · {change.name} · {change.before} → {change.quantity}</b>
      <p>{change === amendments?.at(-1) ? 'Current instructions' : 'Superseded · For reference only'}</p>
    </> : !!amendments?.length && <b>Original ticket · Superseded</b>}
    <ul>{lines.map((line, index) => <li key={index}>{line.quantity} × {line.name}</li>)}</ul>
    <small>Demo · Saved order · Check for duplicates</small>
  </div>
}

function failure(error: unknown) {
  return error instanceof ApiError ? error.message : 'Could not confirm the kitchen ticket. Check the connection and try again.'
}

function useTicket(operationId: string) {
  const [ticket, set] = useState<KitchenTicket>()
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  useEffect(() => {
    let active = true
    getTicket(operationId).then(result => { if (active) set(result) })
      .catch(e => { if (active) warn(failure(e)) })
    return () => { active = false }
  }, [operationId])

  async function print() {
    if (busy || !ticket) return
    wait(true)
    try {
      const current = await getTicket(operationId)
      if (current.number !== ticket.number || current.amendments?.length !== ticket.amendments?.length) throw new Error('Changed ticket')
      window.print()
    } catch (e) {
      set(undefined)
      warn(failure(e))
    } finally { wait(false) }
  }
  return { ticket, error, print, busy }
}

export function KitchenPreview({ operationId, close }: { operationId: string; close: Close }) {
  const { ticket, error, print, busy } = useTicket(operationId)
  const [selected, select] = useState<number>()
  const revision = selected ?? ticket?.amendments?.at(-1)?.revision
  return <Modal title="Kitchen ticket" close={busy ? undefined : close}>
    {error ? <p role="alert">{error}</p> : !ticket ? <p role="status">Checking the saved order…</p> : <>
      {!!ticket.amendments?.length && <label className="ticket-history">Ticket history
        <select value={revision} disabled={busy} onChange={e => select(Number(e.target.value))}>
          <option value={0}>Original ticket</option>
          {ticket.amendments.map(row => <option value={row.revision} key={row.operationId}>
            Amendment {row.revision}{row === ticket.amendments?.at(-1) && ' · Current'}
          </option>)}
        </select>
      </label>}
      <Paper ticket={ticket} selected={revision}/>
      {!ticket.amendments?.length && <p>Only the original held items appear here. Check any changes with the kitchen before printing.</p>}
      <button className="primary" disabled={busy} onClick={print}>
        <Printer size={18}/>{busy ? 'Checking order…' : 'Print ticket'}
      </button>
    </>}
  </Modal>
}
