import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Calculator } from 'lucide-react'
import type { TaxBook, TaxRecord, TaxRule } from '../../shared/tax'
import type { TaxIntent } from '../../shared/taxPrompt'
import { request } from '../request'
import { newId } from '../operation'
import { Browse } from './Browse'
import { RuleEditor } from './rules'
import { CheckEditor } from './check'
import { Confirm, type Approval, type Guards } from './Confirm'
import { start, type CartLine, type Start } from './start'

export type { CartLine } from './start'
type Props = { guards: Guards; cart: CartLine[]; intent: TaxIntent; back: () => void }
type View = Start | Approval
type Ready = Props & { initial: TaxBook; reload: (intent: TaxIntent) => void }

function useEditor({ initial, intent, cart, guards }: Ready) {
  const [book, update] = useState(initial)
  const [view, select] = useState<View>(() => start(initial, intent, cart))
  const [notice, notify] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    guards.mark(['rule', 'check', 'review', 'explanation'].includes(view.page))
    ref.current?.scrollTo(0, 0)
  }, [view, guards.mark])
  function show(next: View) {
    notify('')
    select(next)
  }
  function saved(entry: TaxRule | TaxRecord) {
    const changes = 'rule' in entry ? { rules: [...book.rules, entry] } : { checks: [...book.checks, entry] }
    update({ ...book, ...changes, revision: entry.revision })
    select('rule' in entry ? { page: 'rules' } : { page: 'saved', entry })
    notify('Saved · ' + ('rule' in entry ? 'GST rule' : 'Check') + ' #' + entry.revision)
  }
  return { book, view, notice, show, saved, ref }
}

function edit(approval: Approval): Start {
  return approval.page === 'review' ? { page: 'rule', initial: approval.input.rule }
    : { page: 'check', initial: approval.input.document }
}

type State = ReturnType<typeof useEditor>
function Content(props: Ready & State) {
  const { book, view, show, guards } = props
  const stamp = () => ({ id: newId(), companyId: book.company!.id, revision: book.revision })
  const cancel = () => show({ page: 'rules' })
  if (view.page === 'rule') return <RuleEditor book={book} initial={view.initial} cancel={cancel}
    review={rule => show({ page: 'review', input: { ...stamp(), rule } })}/>
  if (view.page === 'check') return <>
    {view.copied && <p className="workspace-status">Copied the current menu values. Choose the price basis and supply facts.
      This draft leaves the order unchanged.</p>}
    <CheckEditor book={book} initial={view.initial} cancel={cancel} review={(document, result) =>
      show({ page: 'explanation', input: { ...stamp(), document, tradingName: book.brand?.currentName ?? '' }, result })}/>
  </>
  if (view.page === 'review' || view.page === 'explanation') return <Confirm book={book} approval={view} guards={guards}
    saved={props.saved} edit={() => show(edit(view))} cancel={cancel} reload={() => props.reload({ action: 'rules' })}/>
  const read: TaxIntent = view.page === 'saved' ? { action: 'explain', number: view.entry.revision } : { action: view.page }
  return <Browse {...props} view={view} reload={() => props.reload(read)}/>
}

function ReadyWorkspace(props: Ready) {
  const state = useEditor(props)
  const { company, brand } = state.book
  return <main className="workspace-scroll" ref={state.ref}>
    <div className="workspace-page workspace-stack books">
      <header className="books-row">
        <div><h1>GST &amp; tax</h1><p>{company?.legalName}{brand && ' · ' + brand.currentName}</p></div>
        <span className="books-tag"><Calculator size={16}/>Practice · INR</span>
      </header>
      {state.notice && <p role="status" className="workspace-status">{state.notice}</p>}
      <Content {...props} {...state}/>
    </div>
  </main>
}

export function TaxWorkspace(props: Props) {
  const [book, set] = useState<TaxBook>()
  const [error, warn] = useState('')
  const [attempt, retry] = useState(0)
  const [intent, select] = useState(props.intent)
  useEffect(() => {
    let active = true
    request<TaxBook>('/api/company/tax').then(value => { if (active) set(value) })
      .catch(() => { if (active) warn('Unable to load GST rules. Check your access and connection.') })
    return () => { active = false }
  }, [attempt])
  function reload(next: TaxIntent) {
    select(next)
    props.guards.mark(false)
    set(undefined)
    warn('')
    retry(x => x + 1)
  }
  if (book?.company) return <ReadyWorkspace {...props} intent={intent} initial={book} reload={reload}/>
  return <main className="workspace-page workspace-stack">
    {error ? <p role="alert">{error}</p> : <p role="status">{book ? 'Record the legal company in General first.' : 'Loading GST rules…'}</p>}
    {error && <button className="primary" onClick={() => reload(intent)}>Retry</button>}
    <button className="secondary" onClick={props.back}>Back to Books</button>
  </main>
}
