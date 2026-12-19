import { Plus } from 'lucide-react'
import type { BookEntry } from '../../shared/books'
import { firstOpen, lockFor, periods, type Lock, type Period } from '../../shared/books/periods'
import type { Editor } from './useBooks'

export function PeriodFields({ editor }: { editor: Editor }) {
  const { fields, edit } = editor
  return <div className="workspace-fields">
    {(['start', 'end'] as const).map(key => <label key={key} className="workspace-label">
      {key === 'start' ? 'Start date' : 'End date'}
      <input type="date" className="workspace-control" required value={fields[key] ?? ''}
        onChange={e => edit({ ...fields, [key]: e.target.value })}/>
    </label>)}
  </div>
}

export function Periods({ editor }: { editor: Editor }) {
  const rows = periods(editor.books!.entries)
  return <section className="workspace-card workspace-stack">
    <div className="books-row">
      <h2>Accounting periods</h2>
      <button className="primary" onClick={() => editor.open('period')}><Plus size={18}/>Add period</button>
    </div>
    <p>Each period includes both dates. Gaps stay outside the posting calendar.</p>
    {!rows.length && <p>Add the first period starting on your opening date.</p>}
    <ul className="books-list">{rows.map(p => <PeriodRow editor={editor} key={p.start} period={p}/>)}</ul>
  </section>
}

function PeriodRow({ editor, period }: { editor: Editor; period: Period }) {
  const entries = editor.books!.entries
  const locked = lockFor(entries, period.start)
  return <li>
    <div><b>{period.start} – {period.end}</b>{locked && <p>{locked.reason}</p>}</div>
    <div className="books-row">
      <span className="books-tag">{locked ? 'Locked' : 'Open'}</span>
      {firstOpen(entries)?.start === period.start && <button className="secondary"
        aria-label={'Lock period starting ' + period.start}
        onClick={() => editor.open('lock', { start: period.start })}>Lock period</button>}
    </div>
  </li>
}

export function LockSummary({ entries, lock }: { entries: BookEntry[]; lock: Lock }) {
  const period = periods(entries).find(p => p.start === lock.start)
  return <div><b>{lock.start} – {period?.end}</b><p>{lock.reason}</p></div>
}

export function LockFields({ editor: e }: { editor: Editor }) {
  const target = firstOpen(e.books!.entries)
  if (!target || target.start !== e.fields.start) {
    return <p role="alert">Choose the earliest open period in Periods.</p>
  }
  return <>
    <b>{target.start} – {target.end}</b>
    <label className="workspace-label">Reason
      <input className="workspace-control" required maxLength={250} value={e.fields.reason ?? ''}
        onChange={event => e.edit({ ...e.fields, reason: event.target.value })}/>
    </label>
  </>
}
