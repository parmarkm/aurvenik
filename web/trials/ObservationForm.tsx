import { useState, type FormEvent } from 'react'
import { sections, tastingBlockers, type ObservationInput, type Section } from '../../shared/trials'
import { actorCanRecord, canReview, type View } from './model'
import { Check, Choice, entry, Field, Missing, Note, optionalNumber } from './fields'
import { Assessment, assessment } from './Assessment'
import { CostEntry, costs } from './Costs'
import { Readings } from './Readings'
import { Timer } from './Timer'
import { Attach } from './Photos'

type Props = View & { section: Section; stepId?: string; safety?: boolean }

function measured(data: FormData) {
  return Object.fromEntries([...data].filter(([name, value]) => name.startsWith('read:') && value)
    .map(([name, value]) => [name.slice(5), String(value)]))
}

export function observation(data: FormData, section: Section, stepId?: string): ObservationInput {
  const actual = entry(data, 'actual')
  const safety = data.has('safety') ? {
    lots: data.has('lots'), diet: data.has('diet'), allergens: data.has('allergens'), separation: data.has('separation'),
    time: entry(data, 'time'), temperature: entry(data, 'temperature'),
  } : undefined
  return {
    ingredientId: entry(data, 'ingredientId') || undefined, programmeId: entry(data, 'programmeId') || undefined,
    section, stepId, actual, result: entry(data, 'result') as ObservationInput['result'],
    correction: entry(data, 'correction') || undefined, unit: entry(data, 'unit') || undefined,
    elapsedSeconds: optionalNumber(data, 'elapsedSeconds'), measured: measured(data), safety,
    photos: data.getAll('photos').map(String),
    ...section === 'assessment' ? assessment(data) : {},
    ...section === 'costs' ? { costs: costs(data) } : {},
  }
}

export function saveObservation({ run, client }: View, item: ObservationInput, saved?: () => void) {
  const what = item.safety ? 'Sign safety check' : 'Record ' + sections[item.section].toLowerCase()
  const subject = run.sku + ' · ' + run.version + ' · ' + client.book.actor.username
  const details = Object.entries(item.measured ?? {}).map(([label, text]) => label + ' · ' + text)
  const images = client.book.evidence.filter(row => item.photos?.includes(row.id)).map(row => row.caption)
  const summary = [what, subject, item.result, item.actual, item.unit, item.safety?.time, item.safety?.temperature,
    item.correction, ...details, ...images].filter(Boolean).join(' · ')
  client.confirm({ action: 'recordObservation', runId: run.id, revision: run.revision, observation: item }, summary, saved)
}

function Safety() {
  const [outcome, set] = useState('')
  const pass = outcome === 'Pass'
  return <div className="trial-soft workspace-stack">
    <h3>Named safety clearance</h3>
    <p>After checking the limits, verify every item in person. A failed check requires isolation and a fresh batch.</p>
    <Choice label="Safety result" name="result" required value={outcome} onChange={e => set(e.target.value)}>
      <option value="">Select a result</option><option>Pass</option><option>Critical failure</option>
    </Choice>
    <div className="trial-fields">
      <Check name="lots" label="Lots verified" required={pass}/>
      <Check name="diet" label="Diet verified" required={pass}/>
      <Check name="allergens" label="Allergens verified" required={pass}/>
      <Check name="separation" label="Cross-contact controlled" required={pass}/>
      <Field name="time" label="Verified times" required/>
      <Field name="temperature" label="Verified temperatures" required/>
    </div>
    <Check name="safety" label="I attest to this batch’s safety result" required/>
  </div>
}

function Details({ section, run, stepId }: Props) {
  const step = run.formula.steps.find(s => s.id === stepId)
  return <>
    {section === 'process' && <Timer target={step?.timerSeconds}/>}
    <div className="trial-fields">
      <Choice label="Result" name="result" required defaultValue="">
        <option disabled value="">Select a result</option>
        {['Recorded', 'Pass', 'Fail', 'Critical failure', 'N/A', 'Clarification'].map(r => <option key={r}>{r}</option>)}
      </Choice>
      <Field name="unit" label="Unit, if measured"/>
    </div>
    {['process', 'weighing'].includes(section) && <p>Enter a numeric actual with its unit for each ingredient or machine stage.</p>}
    <Readings section={section} formula={run.formula}/>
    {section === 'assessment' && <Assessment/>}
    {section === 'costs' && <CostEntry/>}
  </>
}

export function ObservationForm(props: Props) {
  const { client, run, section, stepId, safety } = props
  const [confirmed, reset] = useState(0)
  if (run.decision || !(safety ? canReview(client) : actorCanRecord(props))) return null
  const reasons = section === 'panel' || section === 'assessment' ? tastingBlockers(run) : []
  if (reasons.length) return <Missing title="Tasting blocked" reasons={reasons}/>
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    saveObservation(props, observation(new FormData(event.currentTarget), section, stepId), () => reset(confirmed + 1))
  }
  return <form className="workspace-stack" key={confirmed} onSubmit={submit}>
    {safety ? <Safety/> : <Details {...props}/>}
    <Note label={safety ? 'Verified evidence' : 'Actual reading or observation'} name="actual" required/>
    <Note label="Deviation, corrective action or reason for N/A" name="correction"/>
    {!safety && <Attach client={client} run={run} stepId={stepId}/>}
    <button className="primary" disabled={client.busy}>{safety ? 'Review clearance' : 'Review observation'}</button>
  </form>
}
