import { useLayoutEffect, useRef, type FormEvent } from 'react'
import type { PosEntry, PosView } from '../../shared/posBilling'
import { stamp, type Guards, type Intent } from './navigation'
import { ItemRules, PosRules } from './PosRules'
import { PosReview } from './PosReview'
import { usePosApproval, usePosData } from './usePosApproval'

type Props = {
  guards: Guards
  mode: NonNullable<Intent['pos']>
  open: (next: Intent, notice?: string, reload?: boolean) => void
}
type ViewProps = Props & { view: PosView; reload: () => void }

function Status({ view: { active, revision } }: Pick<ViewProps, 'view'>) {
  const status = active ? 'Active · v' + active.revision : revision ? 'Paused' : 'Off'
  return <div className="books-row">
    <h2>POS billing</h2>
    <span className="books-tag">{status}</span>
  </div>
}

function Summary({ view, open }: ViewProps) {
  const { active } = view
  return <>
    {active ? <>
      <p>{active.legalName} · GSTIN {active.gstin}</p>
      <p>{active.config.supplierAddress}{active.config.fssai && ' · FSSAI ' + active.config.fssai}</p>
      <p>Approved by {active.actor} · {stamp(active.at)}. Only approved items can be sold at the counter.</p>
      <ItemRules view={view} config={active.config}/>
    </> : <p>POS receipts currently need same-day billing in Books. Approve a format once to issue automatically on cash confirmation.</p>}
    <div className="books-actions">
      <button className="secondary" onClick={() => open({ action: 'overview' })}>Back to billing</button>
      {active && <button className="secondary" onClick={() => open({ action: 'setup', pos: 'pause' })}>Pause automatic billing</button>}
      <button className="primary" onClick={() => open({ action: 'setup', pos: 'configure' })}>Configure POS billing</button>
    </div>
  </>
}

function Draft({ view, pause }: { view: PosView; pause: boolean }) {
  if (pause) return <p>Review pausing automatic issue for all future cash orders at this counter.</p>
  return <>
    <p>Issue a tax invoice or bill of supply for dine-in and takeaway orders when staff confirm cash. Menu prices include tax.</p>
    <p>Review the current contact, logo and footer before approving. Later changes in Settings require a new approval here.</p>
    <p className="workspace-error">Unselected items will be blocked at checkout. Sell taxable and exempt items in separate orders.</p>
    <PosRules view={view}/>
  </>
}

type State = ReturnType<typeof usePosApproval>
type Controls = { state: State; cancel: () => void; reload: () => void; pause: boolean }

function Actions({ state, cancel, reload, pause }: Controls) {
  const { pending, phase, clear, submit } = state
  const busy = phase === 'busy'
  const confirm = pause ? 'Confirm pause' : 'Approve POS billing'
  return <div className="books-actions">
    {!busy && phase !== 'retry' && <>
      <button className="secondary" onClick={cancel}>Cancel</button>
      {pending && !pause && <button className="secondary" onClick={clear}>Edit draft</button>}
    </>}
    {phase === 'stale' ? <button className="primary" onClick={reload}>Reload POS billing</button> :
      pending ? <button className="primary" disabled={busy} onClick={() => submit()}>
        {busy ? 'Saving…' : phase === 'retry' ? 'Retry approval' : confirm}
      </button> : <button className="primary" type="submit" form="pos-draft" disabled={busy}>
        {busy ? 'Checking…' : pause ? 'Review pause' : 'Review formats'}
      </button>}
  </div>
}

function useReviewFocus(pending: State['pending']) {
  const anchor = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    anchor.current?.scrollIntoView({ block: 'start' })
    anchor.current?.focus({ preventScroll: true })
  }, [pending])
  return anchor
}

function Edit({ view, mode, guards, open, reload }: ViewProps) {
  const pause = mode === 'pause'
  function saved(entry: PosEntry) {
    const notice = entry.policy ? 'Automatic POS billing approved · v' + entry.revision : 'Automatic POS billing paused'
    open({ action: 'setup', pos: 'status' }, notice, true)
  }
  const state = usePosApproval(view, guards, saved)
  const anchor = useReviewFocus(state.pending)
  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!state.pending && state.phase === 'ready') void state.submit(pause ? undefined : new FormData(event.currentTarget))
  }
  return <div className="workspace-stack" ref={anchor} tabIndex={-1}>
    <form id="pos-draft" onSubmit={send} hidden={!!state.pending} autoComplete="off">
      <fieldset className="workspace-stack" disabled={!!state.pending || state.phase !== 'ready'}>
        <Draft view={view} pause={pause}/>
      </fieldset>
    </form>
    {state.pending && <PosReview view={view} {...state.pending}/>}
    {state.error && <p role="alert" className="workspace-error">{state.error}</p>}
    <Actions {...{ state, pause, reload }} cancel={() => open({ action: 'overview' })}/>
  </div>
}

export function PosBilling(props: Props) {
  const { view, error, reload } = usePosData()
  if (!view) return error ? <section className="workspace-card workspace-stack">
    <p role="alert" className="workspace-error">{error}</p>
    <div className="books-actions">
      <button className="secondary" onClick={() => props.open({ action: 'overview' })}>Back to billing</button>
      <button className="primary" onClick={reload}>Retry</button>
    </div>
  </section> : <p role="status">Loading POS billing…</p>
  const status = props.mode === 'status' || (props.mode === 'pause' && !view.active)
  return <section className="workspace-card workspace-stack">
    <Status view={view}/>
    {status ? <Summary {...props} view={view} reload={reload}/> : <Edit {...props} view={view} reload={reload}/>}
  </section>
}
