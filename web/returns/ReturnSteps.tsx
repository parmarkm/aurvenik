import { useRef, useState } from 'react'
import {
  returnAllowed, returnConfirmation, returnRequest, type ReturnAction, type ReturnConfirmation,
  type ReturnRequest, type ReturnReview, type ReturnView,
} from '../../shared/returns'
import { Modal } from '../Modal'
import { useStaff } from '../StaffGate'
import { newId } from '../operation'
import { request } from '../request'
import { inr } from '../rupee'
import { message, path, save } from './api'
import { Forms } from './Forms'
import { Decision, History, Original } from './Sale'

type Props = { view: ReturnView; refresh: () => void; action: ReturnAction; pending?: ReturnConfirmation; blocked: boolean }

function useReview(receipt: number) {
  const [review, show] = useState<ReturnReview>()
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  async function prepare(action: ReturnRequest['action'], fields: FormData) {
    if (busy) return
    const result = returnRequest.safeParse({ action, receipt, ...Object.fromEntries(fields) })
    if (!result.success) return warn('Check the fields. Use letters, numbers or . / _ - for the reference.')
    wait(true)
    warn('')
    try {
      show(await request<ReturnReview>(path + '/review', result.data))
    } catch (cause) {
      warn(message(cause))
    } finally {
      wait(false)
    }
  }
  return { error, review, busy, prepare, close: () => show(undefined) }
}

function useConfirmation({ pending, refresh }: Props, { review, close }: ReturnType<typeof useReview>) {
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const sending = useRef(false)
  async function confirm() {
    if (sending.current || (!review && !pending)) return
    sending.current = true
    wait(true)
    const command = pending ?? returnConfirmation.parse({
      id: newId(), request: review?.request, proof: review?.proof, confirmed: true,
    })
    const result = await save(command)
    if (!result.error) return refresh()
    close()
    warn(result.error)
    wait(false)
    sending.current = false
  }
  return { busy, confirm, error }
}

type Control = ReturnType<typeof useConfirmation>

function Review({ review, close, busy, confirm }: Control & { review: ReturnReview; close: () => void }) {
  const { view, request } = review
  const approve = request.action === 'approve'
  return <Modal title={approve ? 'Review full credit' : 'Review refund payout'} close={busy ? undefined : close}>
    <Original view={view}/>
    <div className="return-review">
      <Decision request={request}/>
      {approve ? <p>{view.credits.length ? 'Reuse the existing credit notes.' : 'Issue credit notes for the full bill.'}
        {' '}The refund stays payable until you record a payout.</p> :
        <p>Confirm only after returning the full amount as shown. Aurvenik does not send money.</p>}
    </div>
    <div className="actions flex-wrap">
      <button className="secondary" disabled={busy} onClick={close}>Cancel</button>
      <button className="primary" disabled={busy} onClick={confirm}>
        {busy ? 'Saving…' : (approve ? 'Approve credit · ' : 'Confirm returned · ') + inr(view.total)}
      </button>
    </div>
  </Modal>
}

function Recovery({ pending, busy, confirm }: Control & { pending: ReturnConfirmation }) {
  if (!returnAllowed(useStaff().user?.role, pending.request.action)) {
    return <p className="workspace-error" role="alert">Your current role cannot retry this confirmation. Contact the Owner.</p>
  }
  return <section className="workspace-card workspace-stack">
    <h2>{pending.request.action === 'approve' ? 'Check credit approval' : 'Check refund payout'}</h2>
    <Decision request={pending.request}/>
    <button className="primary" disabled={busy} onClick={confirm}>{busy ? 'Checking…' : 'Retry saved confirmation'}</button>
  </section>
}

export function ReturnSteps(props: Props) {
  const { view, pending, action, refresh, blocked } = props
  const proposal = useReview(view.receipt)
  const control = useConfirmation(props, proposal)
  return <div className="return-columns">
    <div className="workspace-stack">
      <div className="workspace-card"><Original view={view}/></div>
      <History view={view}/>
    </div>
    {!blocked && <div className="workspace-stack">
      {control.error ? <>
        <p className="workspace-error" role="alert">{control.error}</p>
        <button className="secondary" onClick={refresh}>Check latest status</button>
      </> : pending ? <Recovery pending={pending} {...control}/> :
        <Forms view={view} action={action} busy={proposal.busy} prepare={proposal.prepare}/>}
      {proposal.error && <p className="workspace-error" role="alert">{proposal.error}</p>}
    </div>}
    {proposal.review && <Review review={proposal.review} close={proposal.close} {...control}/>}
  </div>
}
