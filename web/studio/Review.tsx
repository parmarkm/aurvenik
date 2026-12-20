import { useRef, useState } from 'react'
import type { StudioInput, StudioReceipt } from '../../shared/studio'
import { Modal } from '../Modal'
import { ApiError } from '../request'
import { save } from './api'

export type Proposal = {
  input: StudioInput; summary: string; saved?: (receipt: StudioReceipt) => void
}
type Props = {
  proposal: Proposal; site: string; actor: string; close: () => void; reload: () => Promise<void>
  complete: (receipt: StudioReceipt) => void
}

function useApproval({ proposal, complete, reload }: Props) {
  const lock = useRef(false)
  const [state, set] = useState<'ready' | 'saving' | 'retry' | 'stale' | 'invalid'>('ready')
  const [error, warn] = useState('')
  async function approve() {
    if (lock.current) return
    lock.current = true
    set('saving')
    warn('')
    try {
      const receipt = await save(proposal.input)
      await reload()
      complete(receipt)
    } catch (cause) {
      const rejected = cause instanceof ApiError && cause.status < 500
      set(!rejected ? 'retry' : cause.status === 409 ? 'stale' : 'invalid')
      warn(rejected ? cause.message : 'Save unconfirmed. Retry this exact request to recover the result.')
      lock.current = false
    }
  }
  return { state, error, approve }
}

export function Review(props: Props) {
  const { state, error, approve } = useApproval(props)
  const locked = state === 'saving' || state === 'retry'
  const { input, summary } = props.proposal
  const action = input.change.action.replace(/([A-Z])/g, ' $1').toLowerCase()
  return <Modal title={'Review ' + action} close={locked ? undefined : props.close}>
    <div className="workspace-stack">
      <strong>{props.site} · {props.actor} · Revision {input.revision}</strong>
      <p className="studio-summary">{summary}</p>
      {error && <p role="alert" className="workspace-error">{error}</p>}
      <div className="actions">
        {!locked && <button className="secondary" onClick={props.close}>Back to edit</button>}
        {state === 'stale' ? <button className="primary" onClick={() => void props.reload().then(props.close).catch(() => {})}>
          Reload records</button> :
          <button className="primary" disabled={state === 'saving' || state === 'invalid'} onClick={approve}>
            {state === 'retry' ? 'Retry confirmation' : state === 'saving' ? 'Saving…' : 'Confirm'}
          </button>}
      </div>
    </div>
  </Modal>
}
