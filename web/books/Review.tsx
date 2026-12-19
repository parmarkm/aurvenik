import type { BookChange, BookEntry } from '../../shared/books'
import { businessDate, time } from '../format'
import { AccountFields } from './Chart'
import type { Editor } from './useBooks'

function Summary({ change }: { change: BookChange }) {
  return <div className="books-row">
    <span><b>{change.code}</b> · {change.name}</span><span className="books-tag">{change.category}</span>
  </div>
}

export function History({ entries }: { entries: BookEntry[] }) {
  return <section className="workspace-card workspace-stack">
    <h2>History</h2>
    {!entries.length && <p>No entries yet.</p>}
    {entries.slice().reverse().map(row => <article key={row.id} className="books-event">
      <h3>#{row.revision} · Account added</h3>
      <p>{row.actor} · {businessDate(row.at)} · {time(row.at)} IST</p>
      <Summary change={row.change}/>
    </article>)}
  </section>
}

function Actions({ editor: e }: { editor: Editor }) {
  const locked = e.status === 'saving' || e.status === 'uncertain'
  return <div className="books-actions">
    {!locked && <button type="button" className="secondary" onClick={() => e.open('chart')}>Cancel</button>}
    {e.review && !locked && <button type="button" className="secondary" onClick={e.reset}>Edit draft</button>}
    {e.status === 'stale' ?
      <button type="button" className="primary" onClick={() => { e.open('chart'); e.reload() }}>Reload books</button> :
      e.review ? <button type="button" className="primary" disabled={e.status === 'saving'} onClick={e.confirm}>
        {e.status === 'uncertain' ? 'Retry save' : locked ? 'Saving…' : 'Confirm changes'}
      </button> : <button className="primary" type="submit">Review changes</button>}
  </div>
}

export function Review({ editor: e }: { editor: Editor }) {
  return <form className="workspace-card workspace-stack" onSubmit={event => {
    event.preventDefault()
    if (e.status === 'editing' && !e.review) e.preview({ kind: e.view, ...e.fields })
  }}>
    <h2>{e.review ? 'Review account' : 'New account'}</h2>
    {e.review ? <Summary change={e.review.change}/> : <AccountFields editor={e}/>}
    {e.message && <p role="alert" className="workspace-error">{e.message}</p>}
    {e.status === 'uncertain' && <p role="alert" className="workspace-error">Save unconfirmed. Retry the original approval.</p>}
    <Actions editor={e}/>
  </form>
}
