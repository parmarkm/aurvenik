import type { BookEntry } from '../../shared/books'
import { BookOpenCheck, RefreshCw } from 'lucide-react'
import { Chart } from './Chart'
import { Entries, History } from './Entries'
import { Review } from './Review'
import { TrialBalance } from './TrialBalance'
import { Periods } from './Periods'
import { useBooks, isDraft, type Editor, type Guards } from './useBooks'
import './books.css'

function Page({ editor: e }: { editor: Editor }) {
  if (e.error) return <section className="workspace-card books-row">
    <p role="alert">Unable to read the books.</p>
    <button className="secondary" onClick={() => e.reload()}>Retry</button>
  </section>
  if (!e.books) return <p role="status">Loading books…</p>
  if (!e.books.company) return <p className="workspace-card">Record the legal company in General first.</p>
  if (isDraft(e.view)) return <Review editor={e}/>
  return <Browse editor={e} entries={e.books.entries}/>
}

function Browse({ editor: e, entries }: { editor: Editor; entries: BookEntry[] }) {
  return <>
    <nav aria-label="Books views" className="books-tabs">
      <button aria-pressed={e.view === 'chart'} onClick={() => e.open('chart')}>Accounts</button>
      <button aria-pressed={e.view === 'periods'} onClick={() => e.open('periods')}>Periods</button>
      <button aria-pressed={e.view === 'entries'} onClick={() => e.open('entries')}>Entries</button>
      <button aria-pressed={e.view === 'trial'} onClick={() => e.open('trial')}>Trial balance</button>
      <button aria-pressed={e.view === 'history'} onClick={() => e.open('history')}>History</button>
      <button aria-label="Refresh books" onClick={() => e.reload()}><RefreshCw size={16}/></button>
    </nav>
    {e.view === 'trial' ? <TrialBalance editor={e}/> : e.view === 'history' ? <section className="workspace-card workspace-stack">
      <h2>History</h2><History entries={entries}/>
    </section> : e.view === 'entries' ? <Entries editor={e}/> :
      e.view === 'periods' ? <Periods editor={e}/> :
      <Chart entries={entries} add={() => e.open('account')}/>}
  </>
}

export default function Books(guards: Guards) {
  const editor = useBooks(guards)
  return <main className="workspace-scroll">
    <div className="workspace-page workspace-stack books">
      <header className="books-row">
        <div><h1>Books</h1><p>{editor.books?.company?.legalName}</p></div>
        <span className="books-tag"><BookOpenCheck size={16}/>Practice · INR</span>
      </header>
      {editor.notice && <p role="status" className="workspace-status">{editor.notice}</p>}
      <Page editor={editor}/>
    </div>
  </main>
}
