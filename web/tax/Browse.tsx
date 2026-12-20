import { ArrowLeft, RefreshCw } from 'lucide-react'
import { taxDecimal, type TaxBook, type TaxRecord } from '../../shared/tax'
import { businessDate, time } from '../format'
import { Explanation } from './check'
import { flows } from './options'
import { Rules } from './rules'
import { fromCart, replace, type CartLine, type Start } from './start'

type Props = {
  view: Start
  book: TaxBook
  cart: CartLine[]
  show: (view: Start) => void
  back: () => void
  reload: () => void
}

function History({ book, show }: Pick<Props, 'book' | 'show'>) {
  return <section className="workspace-card workspace-stack">
    <h2>Saved checks</h2>
    {!book.checks.length && <p>Saved practice checks will appear here with their original rule versions.</p>}
    {book.checks.slice().reverse().map(entry => <article key={entry.id} className="books-event books-row">
      <div>
        <h3>#{entry.revision} · {entry.document.reference}</h3>
        <p>{entry.document.date} · {flows[entry.document.flow]} · {entry.result.site.code}</p>
      </div>
      <b>{entry.result.totals ? '₹' + taxDecimal(entry.result.totals.payable) : 'Stock movement'}</b>
      <button className="secondary" onClick={() => show({ page: 'saved', entry })}>Explain check #{entry.revision}</button>
    </article>)}
  </section>
}

function Saved({ entry }: { entry: TaxRecord }) {
  return <>
    <div className="workspace-card">
      <h2>Saved check #{entry.revision}</h2>
      <p>{entry.legalName}{entry.tradingName && ' · ' + entry.tradingName}</p>
      <p>Recorded by {entry.actor} · {businessDate(entry.at)} · {time(entry.at)} IST</p>
    </div>
    <Explanation document={entry.document} result={entry.result}/>
  </>
}

function Navigation({ view, cart, back, show, reload }: Props) {
  return <nav className="books-tabs" aria-label="GST views">
    <button onClick={back}><ArrowLeft size={16}/> Books</button>
    <button onClick={() => show({ page: 'rules' })} aria-pressed={view.page === 'rules'}>Rules</button>
    <button onClick={() => show({ page: 'check', initial: {} })}>Check tax</button>
    <button onClick={() => show(fromCart(cart))}>Use current order</button>
    <button onClick={() => show({ page: 'history' })} aria-pressed={view.page === 'history'}>Check history</button>
    <button aria-label="Refresh GST" onClick={reload}><RefreshCw size={16}/></button>
  </nav>
}

export function Browse(props: Props) {
  const { view, book, show } = props
  return <>
    <Navigation {...props}/>
    {'issue' in view && view.issue && <p className="workspace-error" role="alert">{view.issue}</p>}
    {view.page === 'rules' && <Rules book={book} add={() => show({ page: 'rule', initial: {} })}
      replace={prior => show(replace(prior))}/>}
    {view.page === 'history' && <History book={book} show={show}/>}
    {view.page === 'saved' && <Saved entry={view.entry}/>}
  </>
}
