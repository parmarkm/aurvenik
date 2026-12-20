import { taxDecimal, type RuleDraft, type TaxBook } from '../../../shared/tax'
import { activityNames, states } from '../../../shared/siteOptions'
import { evidence, evidenceFields } from './options'
import { flows, supplies, treatments } from '../options'

type Props = { rule: RuleDraft; book?: TaxBook }

export function Rate({ rule }: Pick<Props, 'rule'>) {
  if (rule.treatment !== 'taxable') return <span className="books-tag">{treatments[rule.treatment]}</span>
  return <span className="books-tag">
    GST {taxDecimal(rule.gstBps)}%{rule.cessBps ? ' + cess ' + taxDecimal(rule.cessBps) + '%' : ''}
  </span>
}

function Replacement({ rule, book }: Props) {
  const prior = book?.rules.find(row => row.id === rule.replaces)
  if (!prior) return null
  return <div className="workspace-status">
    Replaces rule #{prior.revision} from {rule.from}{rule.from === prior.rule.from ? ' for its entire period' : ''}.
    <div>Previous treatment <Rate rule={prior.rule}/></div>
  </div>
}

export function RuleSummary({ rule, book }: Props) {
  const site = book?.sites.find(row => row.id === rule.siteId)
  const classification = rule.supply === 'goods' ? 'HSN' : 'SAC'
  return <div className="workspace-stack gst-rule">
    <div className="books-row"><b>{rule.item} · {classification} {rule.code}</b><Rate rule={rule}/></div>
    <Replacement rule={rule} book={book}/>
    <dl className="gst-rule-grid">
      <div><dt>Operating site</dt><dd>{site ? site.code + ' · ' + states[site.stateCode] : rule.siteId}</dd></div>
      <div><dt>Activity</dt><dd>{activityNames[rule.activity]}</dd></div>
      <div><dt>Scope</dt><dd>{flows[rule.flow]} · {supplies[rule.supply]}</dd></div>
      <div><dt>Rule dates</dt><dd>{rule.from} to {rule.through}</dd></div>
      <div><dt>Tax treatment</dt><dd>{treatments[rule.treatment]}</dd></div>
      <div><dt>Reverse charge</dt><dd>{rule.reverse ? 'Yes' : 'No'}</dd></div>
      {evidenceFields.map(key => <div key={key}><dt>{evidence[key]}</dt><dd>{rule[key]}</dd></div>)}
    </dl>
  </div>
}
