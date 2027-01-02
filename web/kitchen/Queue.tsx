import { RefreshCw, Search } from 'lucide-react'
import { kitchenNumber } from '../../shared/kitchen/progress'
import { PrivateView } from '../StaffGate'
import { code, stamp, steps, Ticket } from './Ticket'
import { useQueue, type Intent } from './useQueue'
import { Review } from './Review'
import './queue.css'

export type { Intent }
type Open = (intent: Intent) => void
type Controls = { intent: Intent; open: Open }
const recorded = { start: 'Preparation started', ready: 'Marked ready', handoff: 'Handed over' }

function Lookup({ open, intent }: Controls) {
  return <form className="kitchen-lookup" onSubmit={event => {
    event.preventDefault()
    const field = event.currentTarget.querySelector('input')!
    const value = kitchenNumber.safeParse(Number(field.value))
    if (value.success) return open({ action: 'ticket', ticket: value.data })
    field.setCustomValidity('Enter a valid kitchen ticket number.')
    field.reportValidity()
  }}>
    {intent.action !== 'queue' && <button type="button" className="secondary" onClick={() => open({ action: 'queue' })}>
      All open tickets
    </button>}
    <input aria-label="Kitchen ticket number" className="workspace-control" inputMode="numeric" autoComplete="off"
      required pattern="[0-9]{1,10}" placeholder="KOT number" onChange={event => event.target.setCustomValidity('')}/>
    <button className="secondary"><Search size={16}/>Check ticket</button>
  </form>
}

function Results({ rows, warning, problem, error, saved, choose }: ReturnType<typeof useQueue>) {
  const message = problem ?? error ?? warning
  return <>
    {message && <p role="alert" className="workspace-error">{message}</p>}
    {saved && <p role="status" className="workspace-status">
      {code(saved.number)} · {recorded[saved.action]} · {stamp(saved.at)}
    </p>}
    {!rows && !problem && <p role="status">Checking kitchen tickets…</p>}
    {rows && !rows.length && <p>No open tickets. Hold an order at the counter to send it to the kitchen.</p>}
    <div className="kitchen-cards">
      {rows?.map(row => <article key={row.number} aria-label={code(row.number)}>
        <Ticket row={row}/>
        {row.next && row.proof && <button className="primary" onClick={() => choose(row)}>{steps[row.next]}</button>}
      </article>)}
    </div>
  </>
}

export function Queue({ intent, revision, open, close }: Controls & { revision: number; close: () => void }) {
  const state = useQueue(intent, revision)
  const refresh = () => open(intent.action !== 'queue' ? { action: 'ticket', ticket: intent.ticket } : { action: 'queue' })
  return <section className="workspace-card workspace-stack kitchen-queue" aria-label="Kitchen queue">
    <PrivateView/>
    <header>
      <h2>Kitchen queue</h2>
      <button className="secondary" aria-label="Refresh kitchen queue" onClick={refresh}><RefreshCw size={17}/></button>
      <Lookup open={open} intent={intent}/>
    </header>
    <Results {...state}/>
    <Review {...state} close={close}/>
  </section>
}
