import { useState } from 'react'
import type { CustomerErasure } from '../../shared/customers'
import { newId } from '../operation'
import { selection, type Busy, type CustomerSummary } from './types'
import { useAction } from './useAction'

type Props = Busy & {
  customer: CustomerSummary
  clearSelection: () => void
  back: () => void
  done: () => void
}

function notifyTabs(erased: string) {
  try {
    const channel = new BroadcastChannel('aurvenik-customer-events')
    channel.postMessage({ erased })
    channel.close()
  } catch {
    // Offline tabs cannot be recalled. Server checks still reject the obsolete ID.
  }
}

function useErasure(props: Props) {
  const { id, revision } = props.customer
  const [complete, finish] = useState(false)
  const [identityChecked, identify] = useState(false)
  const [retentionChecked, release] = useState(false)
  const { run, retry, error, conflict } = useAction<{ erased: true }>(props)
  function erase() {
    if (!identityChecked || !retentionChecked) return
    const input: CustomerErasure = {
      operationId: newId(), id, revision, identityChecked, retentionChecked, confirmed: true,
    }
    void run('/api/customers/erase', input, () => {
      props.clearSelection()
      notifyTabs(id)
      finish(true)
    })
  }
  return { complete, identify, release, erase, retry, error, conflict, identityChecked, retentionChecked }
}

function Complete({ done }: Pick<Props, 'done'>) {
  return <>
    <p role="status" className="workspace-status">Customer profile erased. Paid receipts are unchanged.</p>
    <p>Close other open views and follow up on any backups and processor copies in the private request register.</p>
    <button className="primary" onClick={done}>Done</button>
  </>
}

export function Erase(props: Props) {
  const step = useErasure(props)
  if (step.complete) return <Complete done={props.done}/>
  const frozen = props.busy || step.retry || step.conflict
  const ready = step.identityChecked && step.retentionChecked && !step.conflict && !props.busy
  return <>
    <div><h3>Review customer erasure</h3><p>{selection(props.customer).display} · Owner only</p></div>
    <p>This permanently removes personal details from the current profile and all earlier versions in this database.
      Paid receipts stay on file. To stop messages only, use Permissions instead.</p>
    <label className="customer-option"><input data-start type="checkbox" disabled={frozen}
      checked={step.identityChecked} onChange={e => step.identify(e.target.checked)}/>
      I verified the requester’s authority and the correct profile</label>
    <label className="customer-option"><input type="checkbox" disabled={frozen}
      checked={step.retentionChecked} onChange={e => step.release(e.target.checked)}/>
      I checked retention requirements and approved erasure</label>
    {step.error && <p role="alert" className="workspace-error">{step.error}</p>}
    <div className="customer-pair">
      <button className="secondary" disabled={props.busy || step.retry} onClick={props.back}>Cancel</button>
      <button className="primary" disabled={!ready} onClick={step.erase}>
        {props.busy ? 'Erasing…' : step.retry ? 'Retry erasure' : 'Erase profile permanently'}
      </button>
    </div>
  </>
}
