import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ReceiptText } from 'lucide-react'
import { accountMapping, type PayableBook, type PayableEntry } from '../../shared/payables'
import { request } from '../request'
import { Browse } from './Browse'
import { endpoint } from './Confirm'
import { Editor } from './Editor'
import { MappingReview } from './Mapping'
import { actions, draft, home, type Guards, type Intent } from './navigation'
import './payables.css'

type Props = { guards: Guards; intent: Intent; back: () => void; remember: (supplier: string) => void }

function useBook(start: Intent) {
  const [intent, select] = useState(start)
  const [book, set] = useState<PayableBook>()
  const [notice, report] = useState('')
  const [error, warn] = useState(false)
  const [version, refresh] = useState(0)
  useEffect(() => {
    let live = true
    request<PayableBook>(endpoint).then(next => { if (live) set(next) }).catch(() => { if (live) warn(true) })
    return () => { live = false }
  }, [version])
  function open(next: Intent, message = '') {
    report(message)
    select(next)
  }
  function reload(next = intent, message = '') {
    set(undefined)
    warn(false)
    open(next, message)
    refresh(n => n + 1)
  }
  return { book, intent, notice, error, open, reload }
}

type State = ReturnType<typeof useBook>

function Content(props: State & { book: PayableBook; back: () => void; guards: Guards }) {
  const { intent, book, open, reload, guards } = props
  if (!draft(intent)) return <Browse {...props} refresh={() => reload()}/>
  const action = intent.action
  const cancel = () => open({ action: home(action), supplier: intent.supplier })
  const mapping = accountMapping(book)
  if (action === 'setup' && mapping) return <section className="workspace-card workspace-stack">
    <p role="status">Payable accounts are already set up.</p>
    <MappingReview books={book.books} mapping={mapping}/>
    <button className="secondary" onClick={cancel}>Back to payables</button>
  </section>
  if (action !== 'setup' && !mapping) return <section className="workspace-card workspace-stack">
    <p role="status">Set up payable accounts before recording this transaction.</p>
    <div className="books-actions"><button className="secondary" onClick={cancel}>Cancel</button>
      <button className="primary" onClick={() => open({ action: 'setup' })}>Set up payable accounts</button></div>
  </section>
  function saved(entry: PayableEntry) {
    const supplier = entry.effect.supplier ?? intent.supplier
    reload({ action: home(action), supplier }, 'Saved · ' + actions[action] + ' · Entry #' + entry.revision)
  }
  return <Editor {...{ action, intent, book, guards, cancel, saved }} reload={() => reload({ action: 'overview' })}/>
}

export function Payables({ intent: start, back, guards, remember }: Props) {
  const state = useBook(start)
  const { book, intent, notice, error, reload } = state
  const page = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const configured = book && !!accountMapping(book)
    guards.mark(!!book?.books.company && draft(intent) && (intent.action === 'setup' ? !configured : !!configured))
    remember(intent.supplier ?? '')
    page.current?.scrollTo(0, 0)
  }, [intent, book])
  return <main className="workspace-scroll" ref={page}><div className="workspace-page workspace-stack books ap-workspace">
    <header className="books-row">
      <div><h1>Payables</h1><p>{book?.books.company?.legalName} {book && '· ' + book.today}</p></div>
      <span className="books-tag"><ReceiptText size={16}/> Practice · INR</span>
    </header>
    {notice && <p role="status" className="workspace-status">{notice}</p>}
    {book?.books.company ? <Content {...state} {...{ book, guards, back }}/> : <>
      {error ? <p role="alert">Unable to load payables. Check access and connection.</p> :
        <p role="status">{book ? 'Record the legal company in General first.' : 'Loading payables…'}</p>}
      {error && <button className="primary" onClick={() => reload()}>Retry</button>}
      <button className="secondary" onClick={back}>Back to Books</button>
    </>}
  </div></main>
}
