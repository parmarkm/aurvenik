import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { BillEntry, BillingPreview, BillingView } from '../../shared/billing'
import { ApiError, request } from '../request'
import { Adjust } from './Adjust'
import { Sale } from './Sale'
import { Settings } from './Settings'
import { Review, type Approval } from './Review'
import { endpoint, tasks, type Draft, type Guards } from './navigation'
import { proposal } from './proposal'

type Props = {
  view: BillingView; intent: Draft; guards: Guards; cancel: () => void; saved: (entry: BillEntry) => void; reload: () => void
}
type Phase = 'ready' | 'loading' | 'saving' | 'retry' | 'stale' | 'invalid'

function useReviewFocus(approval?: Approval) {
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    anchor.current?.scrollIntoView({ block: 'start' })
    anchor.current?.focus({ preventScroll: true })
  }, [approval])
  return anchor
}

function useDraft({ view, intent, guards }: Props) {
  const [approval, set] = useState<Approval>()
  const [error, report] = useState('')
  const [phase, update] = useState<Phase>('ready')
  const anchor = useReviewFocus(approval)
  function reset() {
    set(undefined)
    update('ready')
    report('')
  }
  async function preview(data: FormData) {
    const draft = proposal(view, intent.action, data)
    const preview = await request<BillingPreview>(endpoint + '/preview', draft)
    set({ input: { ...draft, proof: preview.proof }, preview })
  }
  function failed(cause: unknown) {
    const rejected = cause instanceof ApiError && cause.status < 500
    const retry = !!approval && !rejected
    guards.block(retry)
    update(retry ? 'retry' : rejected && cause.status === 409 ? 'stale' : approval ? 'invalid' : 'ready')
    report(retry ? 'Save unconfirmed. Retry this approval to recover the same result.'
      : cause instanceof Error ? cause.message : 'Check the details and retry.')
  }
  return { approval, error, phase, reset, anchor, report, update, preview, failed }
}

function useEditor(props: Props) {
  const { saved, guards } = props
  const draft = useDraft(props)
  const { update, report, approval, preview, failed } = draft
  const lock = useRef(false)
  async function submit(data?: FormData) {
    if (lock.current) return
    lock.current = true
    guards.block(true)
    report('')
    update(approval ? 'saving' : 'loading')
    try {
      if (approval) saved(await request<BillEntry>(endpoint, approval.input, 'PUT'))
      else if (data) await preview(data)
      update('ready')
      guards.block(false)
    } catch (cause) {
      failed(cause)
    } finally { lock.current = false }
  }
  return { ...draft, submit }
}

function Fields(props: Props) {
  const { intent: { action }, view } = props
  if (action === 'setup') return <Settings policy={view.policy}/>
  if (action === 'issue' || action === 'receipt' || action === 'preorder') return <Sale {...props}/>
  return <Adjust {...props}/>
}

type EditorState = ReturnType<typeof useEditor>
function Actions({ state, cancel, reload }: Props & { state: EditorState }) {
  const { approval, submit, phase, reset } = state
  const busy = phase === 'saving' || phase === 'loading'
  return <div className="books-actions">
    {!busy && phase !== 'retry' && <>
      <button type="button" className="secondary" onClick={cancel}>Cancel</button>
      {approval && <button type="button" className="secondary" onClick={reset}>Edit draft</button>}
    </>}
    {phase === 'stale' ? <button type="button" className="primary" onClick={reload}>Reload billing</button> :
      approval ? <button type="button" className="primary" disabled={busy || phase === 'invalid'} onClick={() => submit()}>
        {busy ? 'Saving…' : phase === 'retry' ? 'Retry approval' : 'Confirm changes'}
      </button> : <button type="submit" className="primary" form="billing-draft" disabled={busy}>
        {busy ? 'Checking…' : 'Review changes'}
      </button>}
  </div>
}

function usePromptPreview({ previewSale }: Guards, action: Draft['action'], { approval, phase, anchor }: EditorState) {
  const form = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    if (!previewSale || !['issue', 'fulfil'].includes(action)) return
    // Global Ask AI can only submit the editable form, never an approval or retry.
    previewSale.current = () => {
      if (!approval && phase === 'ready') form.current?.requestSubmit()
      else anchor.current?.focus()
    }
    return () => { previewSale.current = undefined }
  }, [previewSale, action, phase, approval, anchor])
  return form
}

export function Editor(props: Props) {
  const state = useEditor(props)
  const { approval, submit, anchor, phase, error } = state
  const form = usePromptPreview(props.guards, props.intent.action, state)
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!approval && phase === 'ready') void submit(new FormData(event.currentTarget))
  }
  return <div ref={anchor} tabIndex={-1} className="workspace-card workspace-stack">
    <h2>{approval && 'Review · '}{tasks[props.intent.action]}</h2>
    <form ref={form} id="billing-draft" onSubmit={send} hidden={!!approval} autoComplete="off">
      <fieldset className="workspace-stack" disabled={phase === 'loading' || !!approval}>
        <Fields {...props}/>
      </fieldset>
    </form>
    {approval && <Review view={props.view} approval={approval}/>}
    {error && <p role="alert" className="workspace-error">{error}</p>}
    <Actions state={state} {...props}/>
  </div>
}
