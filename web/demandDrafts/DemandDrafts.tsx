import { useEffect, useState, type FormEvent } from 'react'
import { demandDraftCommand, type demandDraftPrompt, type DemandDraftCommand, type DemandDraftView } from '../../shared/demandDrafts'
import { Modal } from '../Modal'
import { newId } from '../operation'
import { inr } from '../rupee'
import { PrivateView } from '../StaffGate'
import { ReceiveDraft, resolveFields, draftAmount } from './Forms'
import { DraftHistory, type DraftSelection } from './History'
import { useDemandDrafts } from './useDemandDrafts'

export type DraftIntent = NonNullable<ReturnType<typeof demandDraftPrompt>>
type Props = { intent: DraftIntent; back: () => void; mark: (dirty: boolean) => void; block: (busy: boolean) => void }

function display(command: DemandDraftCommand, view?: DemandDraftView) {
  if (command.action === 'receive') {
    const invoice = view?.invoices.find(row => row.id === command.invoice)
    return <p>{invoice?.number} · {command.bank} · {command.reference} · {inr(command.amount)} pending clearance</p>
  }
  const draft = view?.rows.find(row => row.received.id === command.draft)?.received
  return <><p>{draft?.number} · {draft?.reference} {draft && ' · ' + inr(draft.amount)}</p>
    <p>{command.action === 'clear' ? 'Bank-confirmed deposit to ' + command.account : command.reason}</p></>
}

function ConfirmDraft({ view, approval, command, close }: {
  view?: DemandDraftView; approval: ReturnType<typeof useDemandDrafts>['approval']; command: DemandDraftCommand; close: () => void
}) {
  return <Modal title="Confirm demand draft action" close={approval.pending || approval.busy ? undefined : close}>
    {approval.pending ? <p>Confirmation pending. Retry to recover this operation before acting again.</p> : display(command, view)}
    {approval.error && <p role="alert">{approval.error}</p>}
    <button className="primary" disabled={approval.busy} onClick={() => void approval.confirm(command)}>
      {approval.busy ? 'Saving…' : approval.pending ? 'Retry demand draft confirmation' :
        command.action === 'receive' ? 'Confirm draft received' : command.action === 'clear' ? 'Confirm bank clearance' : 'Confirm draft returned'}
    </button>
  </Modal>
}

function useDraftEditor({ mark, block }: Props) {
  const [review, prepare] = useState<DemandDraftCommand>()
  const [selection, select] = useState<DraftSelection>()
  const [error, explain] = useState('')
  const data = useDemandDrafts(() => { prepare(undefined); select(undefined) })
  const { busy, pending } = data.approval
  useEffect(() => { mark(!!review || !!selection); return () => mark(false) }, [review, selection, mark])
  useEffect(() => { block(busy); return () => block(false) }, [busy, block])
  function reviewAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const fields = Object.fromEntries(form)
    const raw = selection ? { ...fields, id: newId(), action: selection.action, draft: selection.row.received.id }
      : { ...fields, id: newId(), action: 'receive', amount: draftAmount(form) }
    const parsed = demandDraftCommand.safeParse(raw)
    if (!parsed.success) return explain('Check the invoice, bank name, reference, amount or review details.')
    explain('')
    prepare(parsed.data)
  }
  return { ...data, selection, select, review: pending ?? review, prepare, formError: error, reviewAction }
}

function Resolve({ state, view }: { state: ReturnType<typeof useDraftEditor>; view: DemandDraftView }) {
  const selection = state.selection!
  const clear = selection.action === 'clear'
  return <Modal title={clear ? 'Clear demand draft' : 'Return demand draft'} close={() => state.select(undefined)}>
    <p>{selection.row.received.reference} · {inr(selection.row.received.amount)}</p>
    {clear && <p>Verify the bank has credited the funds before recording clearance.</p>}
    <form className="workspace-stack" onSubmit={state.reviewAction}>
      {resolveFields(view, selection.action)}
      {state.formError && <p role="alert">{state.formError}</p>}
      <button className="primary">Review {clear ? 'clearance' : 'return'}</button>
    </form>
  </Modal>
}

function DraftContent({ state, intent }: { state: ReturnType<typeof useDraftEditor>; intent: DraftIntent }) {
  const { view, review, selection } = state
  if (!view) return state.error ? <button className="secondary" onClick={state.refresh}>Retry demand drafts</button> : <p role="status">Loading demand drafts…</p>
  const filter = intent.action === 'clear' || intent.action === 'return' ? intent.action : undefined
  return <>
    {!view.enabled && <p>Enable demand draft in Settings → Payments to receive new drafts.</p>}
    {!filter && view.enabled && (view.invoices.length ? <ReceiveDraft view={view} submit={state.reviewAction}
      invoice={intent.action === 'receive' ? intent.invoice : undefined}/> : <p>No eligible credit invoices have an available balance.</p>)}
    {state.formError && !selection && <p role="alert">{state.formError}</p>}
    <DraftHistory view={view} review={state.select} filter={filter}/>
    {selection && !review && <Resolve state={state} view={view}/>}
  </>
}

export function DemandDrafts(props: Props) {
  const state = useDraftEditor(props)
  return <main className="workspace-scroll"><PrivateView/>
    <div className="workspace-page workspace-stack books">
      <div className="books-row"><h1>Demand drafts</h1><button className="secondary" onClick={props.back}>Back to Books</button></div>
      {state.error && <p role="alert">{state.error}</p>}
      {state.status && <p role="status">{state.status}</p>}
      <DraftContent state={state} intent={props.intent}/>
      {state.review && <ConfirmDraft view={state.view} command={state.review} approval={state.approval} close={() => state.prepare(undefined)}/>}
    </div>
  </main>
}
