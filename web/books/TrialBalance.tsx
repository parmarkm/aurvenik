import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { periods } from '../../shared/books/periods'
import { trialBalance, type Trial, type TrialRow } from '../../shared/books/trial'
import type { Books } from '../../shared/books'
import { History } from './Entries'
import { inr } from './amount'
import type { Editor } from './useBooks'
import './trial.css'

function Scope({ editor: e, scope }: { editor: Editor; scope: string }) {
  const choices = periods(e.books!.entries)
  return <label className="workspace-label">Report period
    <select className="workspace-control" aria-label="Report period" value={scope}
      onChange={event => e.edit({ scope: event.target.value })}>
      <option value="opening">Opening balances</option>
      {!choices.some(p => p.start === scope) && scope !== 'opening' && <option value={scope}>{scope} · Unknown</option>}
      {choices.map(p => <option key={p.start} value={p.start}>{p.start} – {p.end}</option>)}
    </select>
  </label>
}

function Caption({ report }: { report: Trial }) {
  const { period, locked, cutover, balanced, revision } = report
  const label = period ? (locked ? 'Locked period' : 'Open period') : 'Original opening · ' + cutover
  return <div className="books-row">
    <p>{label} · Books revision {revision}</p>
    <b className={balanced ? 'books-tag' : 'workspace-error'}>{balanced ? 'Balanced' : 'Out of balance'}</b>
  </div>
}

const columns = ['Start Dr', 'Start Cr', 'Debit', 'Credit', 'End Dr', 'End Cr']
const opening = ['Debit', 'Credit']
function Amounts({ period, sums }: { period: boolean; sums: Trial['total'] }) {
  const values = [sums.startDebit, sums.startCredit, sums.debit, sums.credit, sums.endDebit, sums.endCredit]
  const figures = period ? values : values.slice(-2)
  return <>{(period ? columns : opening).map((key, i) =>
    <td key={key}><small>{key}</small>{figures[i] ? inr(figures[i]) : '—'}</td>)}</>
}

function sides(row: TrialRow) {
  return {
    startDebit: row.start > 0n ? row.start : 0n, startCredit: row.start < 0n ? -row.start : 0n,
    debit: row.debit, credit: row.credit,
    endDebit: row.end > 0n ? row.end : 0n, endCredit: row.end < 0n ? -row.end : 0n,
  }
}

function AccountRow({ row, books, period }: { row: TrialRow; books: Books; period: boolean }) {
  const [expanded, toggle] = useState(false)
  return <>
    <tr><th scope="row">
      <button aria-label={'View entries for ' + row.code} disabled={!row.sources.length} aria-expanded={expanded}
        onClick={() => toggle(!expanded)}>
        <span>{row.code} · {row.name}</span>{!!row.sources.length && <ChevronDown size={16}/>}
      </button>
    </th><Amounts period={period} sums={sides(row)}/></tr>
    {expanded && <tr className="trial-sources"><td colSpan={period ? 7 : 3}>
      <History entries={books.entries} rows={row.sources}/>
    </td></tr>}
  </>
}

function Statement({ report, books }: { report: Trial; books: Books }) {
  if (!report.period && !report.cutover) return <p>No opening balances were posted. Choose a period to see its activity.</p>
  return <>
    <Caption report={report}/>
    {report.period && <p>Dr means debit and Cr means credit. Starting balances include any opening entry.</p>}
    <table className="trial-grid" aria-label="Trial balance">
      <thead><tr><th scope="col">Account</th>
        {(report.period ? columns : opening).map(key => <th scope="col" key={key}>{key}</th>)}
      </tr></thead>
      <tbody>{report.rows.map(row => <AccountRow row={row} key={row.code} books={books} period={!!report.period}/>)}</tbody>
      <tfoot><tr><th scope="row">Total</th><Amounts period={!!report.period} sums={report.total}/></tr></tfoot>
    </table>
    <p>Choose an account to inspect the entries behind its balance. A dash represents zero.</p>
  </>
}

function readReport(books: Books, scope: string) {
  try { return trialBalance(books, scope) } catch { return null }
}

export function TrialBalance({ editor }: { editor: Editor }) {
  const scope = editor.fields.scope ?? 'opening'
  const books = editor.books!
  const report = readReport(books, scope)
  return <section className="workspace-card workspace-stack trial">
    <div className="books-row"><h2>Trial balance</h2><Scope editor={editor} scope={scope}/></div>
    {report ? <Statement key={scope} report={report} books={books}/> :
      <p role="alert" className="workspace-error">{report === null
        ? 'A posting has missing references. Check the history before using the report.'
        : 'No accounting period starts on this date. Choose an existing period.'}</p>}
  </section>
}
