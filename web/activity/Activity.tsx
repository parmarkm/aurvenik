import { RefreshCw, Search } from 'lucide-react'
import type { ActivityEntry } from '../../shared/activity'
import { businessDate, time } from '../format'
import { useActivity } from './useActivity'
import './activity.css'

type View = ReturnType<typeof useActivity>

function SearchActivity({ text, setText, busy, search, query }: View) {
  return <form className="workspace-fields" onSubmit={event => { event.preventDefault(); search(text) }}>
    <label className="workspace-label">Search activity
      <input className="workspace-control" type="search" value={text} maxLength={100}
        placeholder="Staff, product, batch or receipt" onChange={event => setText(event.target.value)}/>
    </label>
    <button className="primary" disabled={busy}><Search size={17}/>Search</button>
    {(query.search || text) && <button type="button" className="secondary" onClick={() => search('')}>Clear</button>}
  </form>
}

function linkLabel(entry: ActivityEntry, link: string) {
  if (link === entry.transactionId) return 'Same transaction'
  if (!/^[a-f0-9]{8}-[a-f0-9-]{27}$/i.test(link)) return link
  return 'Reference ' + link.slice(0, 8).toUpperCase()
}

function Event({ entry, search }: { entry: ActivityEntry; search: View['search'] }) {
  return <li>
    <div>
      <strong>{entry.action}</strong>
      <span>{entry.details}</span>
      <small>{entry.actor} · {entry.outlet} · {businessDate(entry.at)} · {time(entry.at)} IST</small>
    </div>
    <details>
      <summary className="workspace-disclosure">Related records</summary>
      <div className="activity-links">
        {[...new Set([...entry.links, entry.transactionId])].map(link =>
          <button key={link} title={link} className="secondary" onClick={() => search(link)}>
            {linkLabel(entry, link)}
          </button>)}
      </div>
    </details>
  </li>
}

function Results({ busy, page, error, retry, older, search, query }: View) {
  return <section className="workspace-card workspace-stack" aria-label="Recorded changes" aria-busy={busy}>
    <h2>{query.search ? 'Results for “' + query.search + '”' : 'Latest changes'}</h2>
    {page?.events.length === 0 && <p>{query.search ? 'No changes match this search.' : 'No changes recorded yet.'}</p>}
    {!!page?.events.length && <ol>{page.events.map(entry => <Event key={entry.number} entry={entry} search={search}/>)}</ol>}
    {busy && <p role="status">Loading activity…</p>}
    {error && <><p className="workspace-error" role="alert">{error}</p>
      <button className="secondary" onClick={retry}>Try again</button></>}
    {page?.more && !error && <button className="secondary" disabled={busy} onClick={older}>Load older changes</button>}
  </section>
}

export default function Activity() {
  const view = useActivity()
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack activity">
    <header>
      <h1>Activity log</h1>
      <button className="secondary" disabled={view.busy} onClick={() => view.search(view.query.search)}>
        <RefreshCw size={17}/>Refresh
      </button>
    </header>
    <section className="workspace-card workspace-stack">
      <SearchActivity {...view}/>
      <p>Try “Show activity for batch 1” or “Show activity by sam”. History begins with v0.1.47.</p>
    </section>
    <Results {...view}/>
  </div></main>
}
