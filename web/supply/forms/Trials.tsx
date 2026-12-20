import { useState } from 'react'
import { formatQuantity } from '../../../shared/supply'
import { deliveries, openIssues, preferred, type Context } from './choices'
import { Field, Select, Units } from './Fields'

export function IssueFields(props: Context) {
  const lots = deliveries(props, 'issue')
  const start = preferred(lots, props.intent)
  const [receipt, select] = useState(start?.value ?? '')
  const chosen = lots.find(row => row.value === receipt)
  if (!lots.length) return <p role="status">No available lots at this site. Receive stock before issuing it.</p>
  return <>
    <Select name="receiptId" label="Available lot" choices={lots} selected={receipt} select={select}/>
    {chosen ? <p>{chosen.label}</p> : props.intent.code && <p>Choose the lot for {props.intent.code}.</p>}
    <Units item={chosen?.item}/>
    <div className="supply-fields">
      <Field name="trial" label="Trial reference" initial={props.intent.trial} readOnly={!!props.intent.runId}/>
      <Field name="quantity" label="Issue quantity" initial={props.intent.quantity}/>
    </div>
    <Field name="reason" label="Reason"/>
    <p>Issuing reduces this lot. Record safe returns and waste when you reconcile the trial.</p>
  </>
}

export function ReconcileFields(props: Context) {
  const issues = openIssues(props)
  const trial = props.intent.trial
  const matches = issues.filter(row => row.issue.trial.toLowerCase() === trial?.toLowerCase())
  const [issue, select] = useState(matches.length === 1 ? matches[0].value : '')
  const chosen = issues.find(row => row.value === issue)
  if (!issues.length) return <p role="status">No open trial issues at this site.</p>
  return <>
    <Select name="issueId" label="Open issue" choices={issues} selected={issue} select={select}/>
    {chosen ? <p>{chosen.issue.trial} · Issued {formatQuantity(chosen.issue.quantity, chosen.item.kind)}</p>
      : trial && <p>Check the open issues for {trial} before continuing.</p>}
    <Units item={chosen?.item}/>
    <ReturnFields key={issue}/>
    <Field name="reason" label="Reason"/>
    <p>Discard is part of usage. This closes the issue even if the trial was cancelled.</p>
  </>
}

function ReturnFields() {
  return <>
    <div className="supply-fields">
      <Field name="returned" label="Returned quantity" initial="0"/>
      <Field name="discarded" label="Discarded quantity" initial="0"/>
    </div>
    <div className="workspace-fields">
      <label><input type="checkbox" name="safe"/> Safe to return</label>
      <label><input type="checkbox" name="cancelled"/> Trial cancelled</label>
    </div>
  </>
}
