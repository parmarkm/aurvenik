import { Plus } from 'lucide-react'
import { activeThrough, type TaxRule, type TaxBook } from '../../../shared/tax'
import { activityNames } from '../../../shared/siteOptions'
import { businessDate, time } from '../../format'
import { flows } from '../options'
import { RuleSummary, Rate } from './RuleSummary'

type Props = { book: TaxBook; add: () => void; replace: (row: TaxRule) => void }
type Listing = Omit<Props, 'add'> & { row: TaxRule }

function RuleRow({ book, replace, row }: Listing) {
  const { rule } = row
  const site = book.sites.find(s => s.id === rule.siteId)
  const end = activeThrough(book, row)
  const next = book.rules.find(r => r.rule.replaces === row.id)
  return <article className="books-event gst-rule" aria-label={'Rule #' + row.revision}>
    <div className="books-row">
      <h3>#{row.revision} · {rule.item}</h3><Rate rule={rule}/>
    </div>
    <p>{site?.code} · {activityNames[rule.activity]} · {flows[rule.flow]} · {rule.supply === 'goods' ? 'HSN' : 'SAC'} {rule.code}</p>
    <div className="books-row">
      <span>{end ? rule.from + ' to ' + end : 'Fully superseded'}</span>
      {next ? <b>Replaced by #{next.revision} from {next.rule.from}</b> :
        <button type="button" className="secondary" onClick={() => replace(row)}>Replace rule #{row.revision}</button>}
    </div>
    <details>
      <summary className="workspace-disclosure">Evidence and history</summary>
      <p>Recorded by {row.actor} · {businessDate(row.at)} · {time(row.at)} IST</p>
      <RuleSummary book={book} rule={rule}/>
    </details>
  </article>
}

export function Rules({ book, add, replace }: Props) {
  return <section className="workspace-card workspace-stack">
    <div className="books-row">
      <h2>GST rules</h2>
      <button className="primary" type="button" onClick={add}><Plus size={18}/>Add GST rule</button>
    </div>
    {!book.rules.length
      ? <p>No rules yet. Add a dated rule for each item and transaction type you want to check.</p>
      : <p>Dates include both days. Replace a rule to keep its earlier version and the evidence behind it.</p>}
    {book.rules.slice().reverse().map(row => <RuleRow key={row.id} book={book} row={row} replace={replace}/>)}
  </section>
}
