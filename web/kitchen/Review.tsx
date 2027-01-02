import { Modal } from '../Modal'
import { code, steps, Ticket } from './Ticket'
import type { useQueue } from './useQueue'

type Control = ReturnType<typeof useQueue> & { close: () => void }

function Recovery({ pending, rows, busy, confirm, problem, close }: Control) {
  if (!pending) return null
  return <Modal title="Check kitchen update" close={busy ? undefined : close}>
    <p role="alert">No confirmation for {code(pending.number)} · {steps[pending.action]}. Reconcile with the kitchen and Owner.
      Do not repeat preparation or delivery.</p>
    {problem ? <p className="workspace-error">{problem}</p> : rows
      ? <Ticket row={rows[0]} recovery/> : <p role="status">Checking the latest ticket…</p>}
    <button className="primary" disabled={busy || !(problem || rows)} onClick={confirm}>
      {busy ? 'Checking…' : 'Retry same confirmation'}
    </button>
    <button className="secondary" disabled={busy} onClick={close}>Check later</button>
  </Modal>
}

export function Review(props: Control) {
  const { pending, selection, current, busy, confirm, choose } = props
  if (pending) return <Recovery {...props}/>
  if (!selection) return null
  const action = selection.command.action
  return <Modal title={steps[action]} close={busy ? undefined : () => choose()}>
    <Ticket row={selection.ticket}/>
    {!current && !busy && <p role="alert" className="workspace-error">Ticket unavailable or changed. Close and review again.</p>}
    <div className="actions">
      <button className="secondary" disabled={busy} onClick={() => choose()}>Cancel</button>
      <button className="primary" disabled={busy || !current} onClick={confirm}>
        {busy ? 'Saving…' : action === 'handoff' ? 'Confirm handoff' : action === 'ready' ? 'Confirm ready' : 'Confirm start'}
      </button>
    </div>
  </Modal>
}
