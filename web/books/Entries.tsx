import { accounts, type BookEntry, type BookChange } from '../../shared/books'
import type { Posting } from '../../shared/books/posting'
import { time, businessDate } from '../format'
import type { Editor } from './useBooks'
import { inr } from './amount'

const labels = { account: 'Account added', period: 'Period opened', opening: 'Opening balances', journal: 'Journal' }

function PostingDetail({ entries, posting }: { entries: BookEntry[]; posting: Posting }) {
  const chart = new Map(accounts(entries).map(a => [a.code, a.name]))
  return <>
    <b>{posting.date} · {posting.narration}</b>
    <ul className="books-list">{posting.lines.map(line => <li key={line.code}>
      <span>{line.code} · {chart.get(line.code)}</span>
      <b>{line.side === 'debit' ? 'Debit' : 'Credit'} {inr(line.paise)}</b>
    </li>)}</ul>
  </>
}

export function Summary({ change, entries }: { change: BookChange; entries: BookEntry[] }) {
  if ('lines' in change) return <PostingDetail posting={change} entries={entries}/>
  if (change.kind === 'period') return <b>{change.start} – {change.end} · Open</b>
  return <div className="books-row">
    <span><b>{change.code}</b> · {change.name}</span><span className="books-tag">{change.category}</span>
  </div>
}

export function History({ entries, rows = entries }: { entries: BookEntry[]; rows?: BookEntry[] }) {
  return <>
    {!rows.length && <p>No entries yet.</p>}
    {rows.slice().reverse().map(row => <article key={row.id} className="books-event">
      <h3>#{row.revision} · {labels[row.change.kind]}</h3>
      <p>{row.actor} · {businessDate(row.at)} · {time(row.at)} IST</p>
      <Summary change={row.change} entries={entries}/>
    </article>)}
  </>
}

export function Entries({ editor: e }: { editor: Editor }) {
  const entries = e.books!.entries
  const rows = entries.filter(row => row.change.kind === 'opening' || row.change.kind === 'journal')
  return <section className="workspace-card workspace-stack">
    <div className="books-row">
      <h2>Entries</h2>
      <button className="primary" onClick={() => e.open('journal')}>New journal</button>
      {!rows.length && <button className="secondary" onClick={() => e.open('opening')}>Opening balances</button>}
    </div>
    {!rows.length && <p>Use the first day of your first period. Check all opening amounts together before posting.</p>}
    <History entries={entries} rows={rows}/>
  </section>
}
