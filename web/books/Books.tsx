import { useContext, useLayoutEffect, useState } from 'react'
import { PromptRoute } from '../PromptRoute'
import { TaxWorkspace, type CartLine } from '../tax/TaxWorkspace'
import { taxPrompt, type TaxIntent } from '../../shared/taxPrompt'
import type { BookEntry } from '../../shared/books'
import { BookOpenCheck, RefreshCw } from 'lucide-react'
import { Chart } from './Chart'
import { Entries, History } from './Entries'
import { Review } from './Review'
import { TrialBalance } from './TrialBalance'
import { Periods } from './Periods'
import { useBooks, isDraft, type Editor, type Guards } from './useBooks'
import './books.css'

type LedgerProps = { editor: Editor; tax: () => void }

function Page({ editor: e, tax }: LedgerProps) {
  if (e.error) return <section className="workspace-card books-row">
    <p role="alert">Unable to read the books.</p>
    <button className="secondary" onClick={() => e.reload()}>Retry</button>
  </section>
  if (!e.books) return <p role="status">Loading books…</p>
  if (!e.books.company) return <p className="workspace-card">Record the legal company in General first.</p>
  if (isDraft(e.view)) return <Review editor={e}/>
  return <Browse editor={e} tax={tax} entries={e.books.entries}/>
}

function Browse({ editor: e, entries, tax }: LedgerProps & { entries: BookEntry[] }) {
  return <>
    <nav aria-label="Books views" className="books-tabs">
      <button aria-pressed={e.view === 'chart'} onClick={() => e.open('chart')}>Accounts</button>
      <button aria-pressed={e.view === 'periods'} onClick={() => e.open('periods')}>Periods</button>
      <button aria-pressed={e.view === 'entries'} onClick={() => e.open('entries')}>Entries</button>
      <button aria-pressed={e.view === 'trial'} onClick={() => e.open('trial')}>Trial balance</button>
      <button aria-pressed={e.view === 'history'} onClick={() => e.open('history')}>History</button>
      <button onClick={tax}>GST &amp; tax</button>
      <button aria-label="Refresh books" onClick={() => e.reload()}><RefreshCw size={16}/></button>
    </nav>
    {e.view === 'trial' ? <TrialBalance editor={e}/> : e.view === 'history' ? <section className="workspace-card workspace-stack">
      <h2>History</h2><History entries={entries}/>
    </section> : e.view === 'entries' ? <Entries editor={e}/> :
      e.view === 'periods' ? <Periods editor={e}/> :
      <Chart entries={entries} add={() => e.open('account')}/>}
  </>
}

function Ledger({ guards, tax }: { guards: Guards; tax: () => void }) {
  const editor = useBooks(guards)
  return <main className="workspace-scroll">
    <div className="workspace-page workspace-stack books">
      <header className="books-row">
        <div><h1>Books</h1><p>{editor.books?.company?.legalName}</p></div>
        <span className="books-tag"><BookOpenCheck size={16}/>Practice · INR</span>
      </header>
      {editor.notice && <p role="status" className="workspace-status">{editor.notice}</p>}
      <Page editor={editor} tax={tax}/>
    </div>
  </main>
}

// Route at the workspace boundary. Only the selected editor receives a prompt.
export default function Books({ cart = [], ...guards }: Guards & { cart?: CartLine[] }) {
  const route = useContext(PromptRoute)
  const [tax, setTax] = useState<TaxIntent>()
  const pending = route?.pending?.task === 'books' ? route.pending : undefined
  const intent = pending && taxPrompt(pending.text)
  useLayoutEffect(() => {
    if (!pending) return
    setTax(intent)
    if (intent) route?.clear()
  }, [pending])
  if (intent) return <p role="status">Opening GST workspace…</p>
  if (tax) return <TaxWorkspace guards={guards} cart={cart} intent={tax} back={() => setTax(undefined)}/>
  return <Ledger guards={guards} tax={() => setTax({ action: 'rules' })}/>
}
