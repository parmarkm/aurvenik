import { programmeTargets, sections, type Observation, type TrialRun, type TrialIssueSnapshot } from '../../shared/trials'
import type { View } from './model'
import { Assessment } from './Assessment'
import { CostResult } from './Costs'
import { Facts, stamp } from './fields'
import { Photos } from './Photos'

type Detail = View & { item: Observation }

function Target({ run, item }: Omit<Detail, 'client'>) {
  const { formula } = run
  const ingredient = formula.ingredients.find(row => row.id === item.ingredientId)
  const step = formula.steps.find(row => row.id === item.stepId)
  const target = programmeTargets(formula).find(row => row.id === item.programmeId)
  if (!ingredient && !step && !target) return null
  return <div>
    {ingredient && <strong>{ingredient.component} · {ingredient.material} · {ingredient.quantity} {ingredient.unit}</strong>}
    {step && <p>{step.action} · {step.target}</p>}
    {target && <p>{target.label}</p>}
  </div>
}

function LotHistory({ issues }: { issues: TrialIssueSnapshot[] }) {
  return issues.map(row => <Facts key={row.issueId} values={{
    Material: row.code, Lot: row.lot, Expiry: row.expiry, Specification: row.specId,
    Issue: row.issueId, Receipt: row.receiptId, Reconciliation: row.reconciliationId,
    Issued: row.issued + ' ' + row.unit, Returned: row.returned + ' ' + row.unit, Discarded: row.discarded + ' ' + row.unit,
    'Issued by': row.operator + ' · ' + stamp(row.issuedAt), 'Closed by': row.reconciledBy + ' · ' + stamp(row.reconciledAt),
    'Safe return': row.safe ? 'Verified' : 'No',
  }}/>)
}

function Reading({ item, client, run }: Detail) {
  const { actual, unit, safety, measured, photos, elapsedSeconds, correction, worksheet } = item
  return <article className="trial-segment workspace-stack">
    <div className="trial-line">
      <strong>{sections[item.section]} · {item.result}</strong>
      <small>{item.operator} · {stamp(item.at)}</small>
    </div>
    <Target run={run} item={item}/>
    <Facts values={{
      Actual: [actual, unit].filter(Boolean).join(' '), Correction: correction, 'Elapsed (s)': elapsedSeconds, ...measured,
    }}/>
    {safety && <p>Safety result recorded by {item.operator} · {safety.time} · {safety.temperature}</p>}
    {item.issues && <LotHistory issues={item.issues}/>}
    {worksheet && <details><summary>Page {worksheet.page} · {worksheet.instance}</summary>
      <Facts values={worksheet.fields}/></details>}
    {item.ratings && <><Assessment saved={item.ratings}/><p>Design · {item.designPass ? 'Pass' : 'Outstanding'}</p></>}
    {item.costs && <CostResult value={item.costs}/>}
    <Photos client={client} ids={photos}/>
  </article>
}

export function History({ items, client, run }: View & { items: Observation[] }) {
  if (!items.length) return <p>No saved observations yet.</p>
  return <div className="workspace-stack">
    {items.slice().reverse().map(item => <Reading key={item.id} run={run} client={client} item={item}/>)}
  </div>
}

export function Outcome({ run }: { run: TrialRun }) {
  const d = run.decision
  if (!d) return null
  return <div className="workspace-stack">
    <h3>{d.outcome} · Locked</h3>
    <Facts values={{ Reason: d.reason, Next: d.next, Responsible: d.responsible, Due: d.due,
      Disposition: d.disposition, Attested: d.operator + ' · ' + stamp(d.at),
      'Full load': d.fullLoad && 'Verified', Unaided: d.unaided && 'Verified' }}/>
  </div>
}
