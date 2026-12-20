import { useState, type FormEvent } from 'react'
import { passBlockers, type DecisionInput } from '../../shared/trials'
import { Check, Choice, entry, Field, Missing, Note } from './fields'
import { History, Outcome } from './History'
import { actorCanRecord, revise, type Tab, type View } from './model'

type Props = View & { navigate: (tab: Tab) => void }

function save({ client, run }: View, outcome: DecisionInput['outcome'], event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const data = new FormData(event.currentTarget)
  const decision = {
    outcome, reason: entry(data, 'reason'), next: entry(data, 'next'), responsible: entry(data, 'responsible') || undefined,
    due: entry(data, 'due') || undefined, disposition: entry(data, 'disposition') || undefined,
    unaided: data.has('unaided'), fullLoad: data.has('fullLoad'),
  }
  client.confirm({ action: 'recordDecision', runId: run.id, revision: run.revision, decision },
    [run.sku, run.version, outcome + ' · sign and lock this batch', decision.reason,
      decision.next, decision.responsible, decision.due, decision.disposition].filter(Boolean).join(' · '))
}

function DecisionForm(props: View) {
  const { run, client } = props
  const [outcome, select] = useState<DecisionInput['outcome']>('Revise')
  const open = outcome === 'Revise' || outcome === 'Hold'
  return <form className="workspace-stack" onSubmit={event => save(props, outcome, event)}>
    <Choice label="Outcome" value={outcome} onChange={e => select(e.target.value as typeof outcome)}>
      {['Pass', 'Revise', 'Hold', 'Reject', 'Abandon'].map(result => <option key={result}>{result}</option>)}
    </Choice>
    <Note label="Reason, fault and likely cause" name="reason" required/>
    <Note label="Next action or single change" name="next" required/>
    <Note label="Isolation, lots, time, action and disposition" name="disposition"/>
    {open && <div className="trial-fields">
      <Field name="responsible" label="Responsible person" required/>
      <Field name="due" label="Due date" type="date" required/>
    </div>}
    {run.stage === 'T06' && <Check name="fullLoad" label="I verified full load, yield, positions and defects"/>}
    {run.stage === 'T07' && <Check name="unaided" label="I worked from the instructions without coaching"/>}
    <Check label={'I attest to this outcome as ' + client.book.actor.username} required/>
    <button className="primary" disabled={client.busy || (outcome === 'Pass' && passBlockers(run, client.book.evidence).length > 0)}>Review decision</button>
  </form>
}

export function Decision(props: Props) {
  const { run, client, navigate } = props
  const faults = run.observations.filter(o => ['Fail', 'Critical failure', 'Clarification'].includes(o.result))
  if (run.decision) return <div className="workspace-stack">
    <Outcome run={run}/>
    <div className="trial-nav">
      <button className="secondary" onClick={() => navigate('fork')}>Repeat unchanged</button>
      <button className="primary" onClick={() => revise(props)}>Prepare revision</button>
    </div>
  </div>
  return <div className="workspace-stack">
    <Missing title="Before a pass" reasons={passBlockers(run, client.book.evidence)}/>
    {faults.length > 0 && <History run={run} client={client} items={faults}/>}
    {actorCanRecord(props) && <DecisionForm {...props}/>}
  </div>
}
