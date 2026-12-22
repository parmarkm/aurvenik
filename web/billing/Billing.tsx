import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReceiptText } from 'lucide-react'
import type { BillingView, BillEntry } from '../../shared/billing'
import { ApiError, request } from '../request'
import { PrivateView } from '../StaffGate'
import { editing, endpoint, type Guards, type Intent } from './navigation'
import { Browse } from './Browse'
import { PosBilling } from './PosBilling'
import { Editor } from './Editor'
import { Receipt } from './Receipt'
import './billing.css'

type Props = { intent: Intent; guards: Guards; back: () => void }

function useData(receipt?: number) {
  const [view, set] = useState<BillingView>()
  const [error, fail] = useState('')
  const [version, refresh] = useState(0)
  useEffect(() => {
    let active = true
    request<BillingView>(endpoint + (receipt ? '?receipt=' + receipt : '')).then(data => {
      if (active) set(data)
    }).catch(cause => {
      if (active) fail(cause instanceof ApiError ? cause.message : 'Unable to load billing. Check your connection.')
    })
    return () => { active = false }
  }, [version, receipt])
  function reset() {
    set(undefined)
    fail('')
    refresh(n => n + 1)
  }
  return { view, error, reset }
}

function useView(initial: Intent) {
  const [intent, select] = useState(initial)
  const [message, report] = useState('')
  const receipt = intent.action === 'receipt' ? intent.receipt : undefined
  const { view, error, reset } = useData(receipt)
  function open(next: Intent, notice = '', reload = false) {
    if (reload || (next.action === 'receipt' ? next.receipt : undefined) !== receipt) reset()
    select(next)
    report(notice)
  }
  return { view, intent, error, message, open, receipt }
}

function Page({ state, guards, back }: Pick<Props, 'guards' | 'back'> & { state: ReturnType<typeof useView> }) {
  const { view, intent, open, error, receipt } = state
  const home = () => open({ action: 'overview' })
  const reload = () => open({ action: 'overview' }, '', true)
  if (!view) return error ? <section className="workspace-card workspace-stack">
    <p role="alert">{error}</p>
    <div className="books-actions"><button className="secondary" onClick={back}>Back to Books</button>
      {receipt && <button className="secondary" onClick={() => open({ action: 'receipt' })}>Choose another receipt</button>}
      <button className="primary" onClick={() => open(intent, '', true)}>Retry</button></div>
  </section> : <p role="status">Loading billing…</p>
  if (!editing(intent)) return <Browse {...{ view, intent, open, back, reload }}/>
  if ((intent.action !== 'setup' || intent.pos) && !view.policy) return <section className="workspace-card workspace-stack">
    <p>Review your sales accounts and payment terms before billing.</p>
    <div className="books-actions"><button className="secondary" onClick={home}>Cancel</button>
      <button className="primary" onClick={() => open({ action: 'setup' })}>Set up billing</button></div>
  </section>
  if (intent.pos) return <PosBilling key={intent.pos} mode={intent.pos} guards={guards} open={open}/>
  if (intent.action === 'receipt' && !view.receipt) return <Receipt view={view} open={open} cancel={home}/>
  function saved(entry: BillEntry) {
    const next = entry.change.kind === 'preorder' ? 'preorders' : 'overview'
    open({ action: next }, 'Saved · B' + entry.revision + (entry.document ? ' · ' + entry.document.number : ''), true)
  }
  return <Editor {...{ view, intent, guards, saved, reload, cancel: home }}/>
}

export function Billing({ intent, guards, back }: Props) {
  const state = useView(intent)
  const page = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    guards.mark(!!state.view && editing(state.intent) && state.intent.pos !== 'status')
    page.current?.scrollTo(0, 0)
  }, [state.intent, state.view])
  return <main className="workspace-scroll" ref={page}>
    <PrivateView/>
    <div className="workspace-page workspace-stack books billing-workspace">
      <header className="books-row">
        <div><h1>Sales and billing</h1><p>{state.view?.today} · India time</p></div>
        <span className="books-tag"><ReceiptText size={16}/>Practice · INR</span>
      </header>
      {state.message && <p className="workspace-status" role="status">{state.message}</p>}
      <Page {...{ state, guards, back }}/>
    </div>
  </main>
}
