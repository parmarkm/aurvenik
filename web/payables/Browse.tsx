import { ArrowLeft, RefreshCw } from 'lucide-react'
import { accountMapping } from '../../shared/payables'
import { MappingReview } from './Mapping'
import { sections, type Scope } from './navigation'
import { statement, type Report } from './report'
import { History, InputTax, Unbilled } from './Reports'
import { Statement, Totals } from './Statement'

type Props = Scope & { back: () => void; refresh: () => void }

function Navigation({ intent, open, back, refresh }: Props) {
  return <nav className="books-tabs" aria-label="Payables views">
    <button onClick={back}><ArrowLeft size={16}/> Books</button>
    {Object.entries(sections).map(([key, label]) =>
      <button key={key} aria-pressed={intent.action === key}
        onClick={() => open({ action: key as keyof typeof sections, supplier: intent.supplier })}>{label}</button>)}
    <button aria-label="Refresh payables" onClick={refresh}><RefreshCw size={16}/></button>
  </nav>
}

function Accounts({ book, open }: Scope) {
  const mapping = accountMapping(book)
  if (!mapping) return <section className="workspace-card workspace-stack">
    <h2>Connect the chart of accounts</h2>
    <p>Review the account codes first. Open a period under Books → Periods before posting.</p>
    <div className="ap-buttons">
      <button className="primary" onClick={() => open({ action: 'setup' })}>Set up payable accounts</button>
    </div>
  </section>
  return <details className="workspace-card">
    <summary className="workspace-disclosure">Payable accounts</summary>
    <MappingReview books={book.books} mapping={mapping}/>
  </details>
}

function Filter({ report, open, intent }: Scope & { report: Report }) {
  return <div className="books-row ap-filter">
    <label className="workspace-label">Supplier filter
      <select className="workspace-control" aria-label="Supplier filter" value={report.supplier ?? ''}
        onChange={e => open({ action: intent.action, supplier: e.target.value || undefined })}>
        <option value="">All suppliers</option>
        {report.names.map(name => <option key={name}>{name}</option>)}
      </select>
    </label>
    <button className="secondary" onClick={() => open({ action: intent.action })}>Reset filters</button>
  </div>
}

function Panel(props: Scope & { report: Report }) {
  switch (props.intent.action) {
    case 'unbilled': return <Unbilled {...props}/>
    case 'itc': return <InputTax {...props}/>
    case 'history': return <History {...props}/>
    default: return <Statement {...props}/>
  }
}

export function Browse(props: Props) {
  const { book, intent } = props
  const report = statement(book, intent.supplier)
  const missing = (intent.supplier || intent.currentSupplier) && !report.supplier
  const overview = intent.action === 'overview'
  const configured = !!accountMapping(book)
  return <>
    <Navigation {...props}/>
    {!configured && <Accounts {...props}/>}
    <Filter {...props} report={report}/>
    {missing ? <p role="alert" className="workspace-error">Choose a supplier to see their statement.</p> : <>
      {intent.action !== 'history' && <Totals report={report}/>}
      <Panel {...props} report={report}/>
    </>}
    {overview && configured && <Accounts {...props}/>}
  </>
}
