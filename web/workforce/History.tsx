import type { Workforce, WorkforceEntry } from '../../shared/workforce'
import { businessDate, time } from '../format'
import { dutyText } from './summary'
import { SiteSummary } from './Sites'

function SavedFacts({ change, book }: { change: WorkforceEntry['change']; book: Workforce }) {
  if (change.kind === 'mapping') return <SiteSummary book={book} mapping={change.mapping}/>
  const { employee: person } = change
  return <>
    <strong>{person.name} · {person.code}</strong>
    <p>{person.job} · {person.active ? 'Active' : 'Archived'} · {person.username || 'No linked account'}</p>
    {person.username && <p>{person.duties.map(duty => dutyText(book, duty)).join(' / ') || 'No site duties'}</p>}
  </>
}

export function History({ book }: { book: Workforce }) {
  return <section className="workspace-card">
    <h2>Employee history</h2>
    <p>{book.history.length ? 'Each entry shows the details approved at that time.' : 'No saved changes yet.'}</p>
    <ol className="people-list">
      {book.history.slice().reverse().map(row => <li key={row.id}>
        <p>#{row.revision} · {row.actor} · {businessDate(row.at)} · {time(row.at)} IST</p>
        <SavedFacts book={book} change={row.change}/>
      </li>)}
    </ol>
  </section>
}
