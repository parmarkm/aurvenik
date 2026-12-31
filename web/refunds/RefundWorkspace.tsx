import type { Authority } from '../../shared/preorders'
import { useState } from 'react'
import { refundAccess, type refundPrompt, type RefundCommand, type RefundRow } from '../../shared/advanceRefunds'
import { businessDate, time } from '../format'
import { Modal } from '../Modal'
import { inr } from '../rupee'
import { useStaff } from '../StaffGate'
import { ApproveForm, RecordForm } from './RefundForms'
import { useRefundConfirmation, useRefundList } from './useRefunds'

export type RefundIntent = NonNullable<ReturnType<typeof refundPrompt>>
type Stage = RefundCommand['action']
type Selection = { row: RefundRow; stage: Stage }
type Confirmation = ReturnType<typeof useRefundConfirmation>

function DisplayTime({ at }: { at: string }) {
  return <>{businessDate(at)} · {time(at)} IST</>
}

function RefundCard({ row, open, approve, record }: {
  row: RefundRow; open: (selection: Selection) => void; approve: boolean; record: boolean
}) {
  const { original, approval, payout } = row
  return <article className="workspace-card workspace-stack">
    <h2>Pre-order B{original.revision} · {inr(original.amount)}</h2>
    <p>Received by {original.actor} via {original.method.toUpperCase()} · <DisplayTime at={original.at}/></p>
    {approval ? <div>
      <p>Approved by {approval.actor} · {approval.method.toUpperCase()} · <DisplayTime at={approval.at}/></p>
      <p>{approval.reason}{approval.exception && ' · Method exception: ' + approval.exception}</p>
    </div> : <p>Awaiting approval</p>}
    {payout && <p>Refunded by {payout.actor} · <DisplayTime at={payout.at}/>
      {payout.reference && ' · Reference ' + payout.reference}</p>}
    {!approval && approve && <button className="secondary" onClick={() => open({ row, stage: 'approve' })}>Approve refund</button>}
    {approval && !payout && record && <button className="primary" onClick={() => open({ row, stage: 'record' })}>Record refund</button>}
  </article>
}

function Review({ command, row }: { command: RefundCommand; row?: RefundRow }) {
  return <div className="workspace-stack" aria-label="Refund review">
    {row && <p>Pre-order B{row.original.revision} · {inr(row.original.amount)} by {
      (command.action === 'approve' ? command.method : row.approval?.method)?.toUpperCase()
    }</p>}
    {command.action === 'approve' ? <p>{command.reason}{command.exception && ' · Method exception: ' + command.exception}</p>
      : <><p>Confirm only after the approved amount has been returned.</p>
        {command.reference && <p>Reference {command.reference}</p>}</>}
  </div>
}

function RefundDialog({ choice, confirmation, close, grant }: { grant?: Authority; choice?: Selection; confirmation: Confirmation; close: () => void }) {
  const [review, prepare] = useState<RefundCommand>()
  const { pending, busy, error, post } = confirmation
  const command = pending ?? (review && grant ? {
    ...review, policyRevision: grant.revision, directoryRevision: grant.directoryRevision,
  } : review)
  const stage = command?.action ?? choice?.stage
  const row = choice?.row
  return <Modal title={stage === 'approve' ? 'Approve advance refund' : 'Record advance refund'}
    close={busy || pending ? undefined : close}>
    {error && <p role="alert">{error}</p>}
    {pending ? <p>Confirmation pending. Retry the saved request before taking further action on this refund.</p> :
      command ? <Review command={command} row={row}/> :
        row && <>
          <p>Pre-order B{row.original.revision} · {inr(row.original.amount)} · Originally {row.original.method.toUpperCase()}</p>
          {stage === 'approve' ? <ApproveForm row={row} review={prepare}/> : <RecordForm row={row} review={prepare}/>}
        </>}
    {command && <div className="actions">
      {!pending && <button className="secondary" disabled={busy} onClick={() => prepare(undefined)}>Edit refund</button>}
      <button className="primary" disabled={busy} onClick={() => void post(command)}>
        {busy ? 'Saving…' : pending ? 'Retry refund confirmation' : stage === 'approve' ? 'Confirm refund approval' : 'Confirm money returned'}
      </button>
    </div>}
  </Modal>
}

function visibleRows(rows: RefundRow[] | undefined, intent: RefundIntent) {
  if (intent.action === 'list') return rows
  return rows?.filter(row => row.original.revision === intent.revision)
}

function useRefundWorkspace() {
  const list = useRefundList()
  const [choice, open] = useState<Selection>()
  const [note, announce] = useState('')
  const confirmation = useRefundConfirmation(event => {
    open(undefined)
    list.reload()
    if (event) announce(event.action === 'approve' ? 'Refund approved.' : 'Refund recorded.')
  })
  return { list, choice, open, note, confirmation }
}

export function RefundWorkspace({ intent, all, back, grant }: { grant?: Authority; intent: RefundIntent; all: () => void; back?: () => void }) {
  const { list, choice, open, note, confirmation } = useRefundWorkspace()
  const role = useStaff().user?.role
  const approve = (grant ? grant.actions.includes('approve') : refundAccess(role, 'approve')) && intent.action !== 'record'
  const record = (grant ? grant.actions.includes('record') : refundAccess(role, 'record')) && intent.action !== 'approve'
  const rows = visibleRows(list.rows, intent)
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack">
    <h1>Pre-order refunds</h1>
    <div className="actions">
      <button className="secondary" onClick={list.reload}>Refresh refunds</button>
      {intent.action !== 'list' && <button className="secondary" onClick={all}>All refunds</button>}
      {back && <button className="secondary" onClick={back}>Back to sales</button>}
    </div>
    {note && <p role="status">{note}</p>}
    {list.error && <p role="alert">{list.error}</p>}
    {confirmation.error && !choice && !confirmation.pending && <p role="alert">{confirmation.error}</p>}
    {!rows && !list.error && <p role="status">Loading refunds…</p>}
    {rows?.length === 0 && <p>{intent.action === 'list' ? 'No cancelled pre-orders with an advance.' : 'No refundable advance found for B' + intent.revision + '.'}</p>}
    {rows?.map(row => <RefundCard key={row.original.id} row={row} open={open} approve={approve} record={record}/>)}
    {(choice || confirmation.pending) && <RefundDialog grant={grant} choice={choice} confirmation={confirmation} close={() => open(undefined)}/>}
  </div></main>
}
