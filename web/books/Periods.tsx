import { Plus } from 'lucide-react'
import { periods } from '../../shared/books/periods'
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
    <ul className="books-list">{rows.map(p => <li key={p.start}>
      <b>{p.start} – {p.end}</b><span className="books-tag">Open</span>
    </li>)}</ul>
  </section>
}
