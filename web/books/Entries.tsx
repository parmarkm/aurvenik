import { LockSummary } from './Periods'
import { accounts, type BookEntry, type BookChange } from '../../shared/books'
import { billingPosting, payablePosting, reversedBy, reversedPosting } from '../../shared/books/reverse'
import type { Posting } from '../../shared/books/posting'
import { time, businessDate } from '../format'
import type { Editor } from './useBooks'
import { inr } from './amount'

const labels = { account: 'Account added', period: 'Period opened', opening: 'Opening balances', journal: 'Journal', reverse: 'Reversal', lock: 'Period locked' }

function PostingDetail({ entries, posting }: { entries: BookEntry[]; posting: Omit<Posting, 'kind'> }) {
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
  if (change.kind === 'lock') return <LockSummary entries={entries} lock={change}/>
  if (change.kind === 'reverse') {
    const opposite = reversedPosting(entries, change)
    return <><p>Reversal of #{change.original}</p>
      {opposite && <PostingDetail posting={opposite} entries={entries}/>}</>
  }
  if ('lines' in change) return <PostingDetail posting={change} entries={entries}/>
  if (change.kind === 'period') return <b>{change.start} – {change.end} · Open</b>
  return <div className="books-row">
    <span><b>{change.code}</b> · {change.name}</span><span className="books-tag">{change.category}</span>
  </div>
}

type Records = { entries: BookEntry[]; rows?: BookEntry[]; open?: Editor['open'] }

function Correction({ row, entries, open }: Records & { row: BookEntry }) {
  if (!('lines' in row.change)) return null
  if (payablePosting(row.change)) return <p>Linked to Payables · Review adjustments there.</p>
  if (billingPosting(row.change)) return <p>Linked to Billing · Review adjustments there.</p>
  const correction = reversedBy(entries, row.revision)
  if (correction) return <p>Reversed by #{correction.revision}</p>
  if (!open) return null
  return <button className="secondary" onClick={() => open('reverse', { original: String(row.revision) })}>
    Reverse entry #{row.revision}
  </button>
}

export function History({ entries, rows = entries, open }: Records) {
  return <>
    {!rows.length && <p>No entries yet.</p>}
    {rows.slice().reverse().map(row => <article key={row.id} className="books-event">
      <h3>#{row.revision} · {labels[row.change.kind]}</h3>
      <p>{row.actor} · {businessDate(row.at)} · {time(row.at)} IST</p>
      <Summary change={row.change} entries={entries}/>
      <Correction row={row} entries={entries} open={open}/>
    </article>)}
  </>
}

export function Entries({ editor: e }: { editor: Editor }) {
  const entries = e.books!.entries
  const rows = entries.filter(row => 'lines' in row.change || row.change.kind === 'reverse')
  return <section className="workspace-card workspace-stack">
    <div className="books-row">
      <h2>Entries</h2>
      <button className="primary" onClick={() => e.open('journal')}>New journal</button>
      {!rows.length && <button className="secondary" onClick={() => e.open('opening')}>Opening balances</button>}
    </div>
    {!rows.length && <p>Use the first day of your first period. Check all opening amounts together before posting.</p>}
    <History entries={entries} rows={rows} open={e.open}/>
  </section>
}
