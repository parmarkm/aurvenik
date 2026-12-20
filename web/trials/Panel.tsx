import { useState, type FormEvent } from 'react'
import { evaluatePanel, tastingBlockers, type GuestPair, type TrialRun } from '../../shared/trials'
import { Check, Choice, entry, Facts, Field, Missing, Note, stamp } from './fields'
import { Assessment } from './Assessment'
import { canReview, type Open, type View } from './model'

type Pair = { a: TrialRun; b: TrialRun }
type Codes = NonNullable<TrialRun['codes']>

function pair(data: FormData): GuestPair {
  return {
    guest: entry(data, 'guest'), first: entry(data, 'first') as GuestPair['first'],
    vote: entry(data, 'vote') as GuestPair['vote'], eligible: data.has('eligible'),
    liking: Number(entry(data, 'liking')), familiarity: Number(entry(data, 'familiarity')),
    seasoning: Number(entry(data, 'seasoning')), comment: entry(data, 'comment'),
    temperature: entry(data, 'temperature'), age: entry(data, 'age'), drink: entry(data, 'drink'),
  }
}

function Codes({ codes, count }: { codes: Codes; count: number }) {
  return <>
    <Choice label="Served first" name="first" defaultValue={count % 2 ? 'B' : 'A'}>
      <option value="A">{codes.A}</option><option value="B">{codes.B}</option>
    </Choice>
    <Choice label="Preferred code" name="vote" defaultValue="" required>
      <option value="">Choose after tasting</option>
      <option value="A">{codes.A}</option><option value="B">{codes.B}</option><option value="tie">Tie</option>
    </Choice>
  </>
}

function Guest({ codes, count, add }: { codes: Codes; count: number; add: (p: GuestPair) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    add(pair(new FormData(event.currentTarget)))
  }
  return <form className="trial-soft workspace-stack" onSubmit={submit}>
    <h3>Anonymous pair {count + 1}</h3>
    <p>Chef only. Keep this screen private and show guests only the coded servings. Match age, temperature and drink.
      Serve each code first six times.</p>
    <div className="trial-fields">
      <Field label="Anonymous guest ID" name="guest" required/>
      <Field label="Sample age" name="age" required/>
      <Field label="Service temperature" name="temperature" required/>
      <Field label="Drink" name="drink" required/>
      <Codes codes={codes} count={count}/>
      <Field label="Liking (1–5)" name="liking" type="number" min="1" max="5" required/>
      <Field label="Familiarity (1–5)" name="familiarity" type="number" min="1" max="5" required/>
      <Field label="Seasoning (3 balanced)" name="seasoning" type="number" min="1" max="5" required/>
    </div>
    <Note name="comment" label="First flavour, unaided comments and reorder intent"/>
    <Check name="eligible" label="Pair meets eligibility requirements"/>
    <button className="secondary">Add pair to review</button>
  </form>
}

function Votes({ pairs, remove }: { pairs: GuestPair[]; remove?: (index: number) => void }) {
  return <details><summary>All votes ({pairs.length})</summary>
    {pairs.map((p, i) => <div className="trial-line" key={i}>
      <Facts values={{ Guest: p.guest, First: p.first, Vote: p.vote, Eligible: p.eligible ? 'Yes' : 'No',
        Liking: p.liking, Familiarity: p.familiarity, Seasoning: p.seasoning,
        Drink: p.drink, Temperature: p.temperature, Age: p.age, Comment: p.comment }}/>
      {remove && <button className="secondary" onClick={() => remove(i)}>Remove {p.guest}</button>}
    </div>)}
  </details>
}

export function PanelResults({ a, b, pairs }: Pair & { pairs: GuestPair[] }) {
  const { valid, votes, liking, familiarity, seasoning, blockers, qualifies } = evaluatePanel(pairs, a, b)
  const assessment = b.observations.findLast(item => item.ratings)
  return <>
    <Facts values={{
      'Valid pairs': valid + '/12', 'A votes': votes.A, 'B votes': votes.B, Ties: votes.tie,
      'Median liking': liking ?? '—', 'Median familiarity': familiarity ?? '—', 'Median seasoning': seasoning ?? '—',
    }}/>
    {assessment && <Assessment saved={assessment.ratings}/>}
    <Missing title="B cannot qualify yet" reasons={blockers}/>
    {qualifies && <p className="workspace-status">B qualifies for a repeat. A stays selected until an explicit decision.</p>}
  </>
}

function PanelReview({ a, b, client }: Pair & Pick<View, 'client'>) {
  const [pairs, set] = useState(b.panel?.pairs ?? [])
  const editable = !b.decision && canReview(client)
  const codes = b.codes!
  const clear = !tastingBlockers(a).length && !tastingBlockers(b).length
  function save(selection?: 'A' | 'B') {
    client.confirm({ action: 'evaluatePanel', runId: b.id, revision: b.revision, pairs, selection },
      b.sku + ' · ' + b.version + ' · ' + pairs.length + ' pairs · ' + (selection ? 'Choose ' + selection + ' to repeat' : 'Save votes'))
  }
  return <div className="workspace-stack">
    <details><summary>Chef only · Serving key</summary>A · {a.version} · {codes.A} / B · {b.version} · {codes.B}</details>
    {editable && clear && <Guest codes={codes} count={pairs.length} key={pairs.length} add={p => set([...pairs, p])}/>}
    <PanelResults a={a} b={b} pairs={pairs}/>
    <Votes pairs={pairs} remove={editable ? i => set(pairs.filter((_, j) => i !== j)) : undefined}/>
    {b.panel && <p>Saved · {b.panel.operator} · {stamp(b.panel.at)} · Selection {b.panel.selection ?? 'pending'}</p>}
    {editable && clear && <div className="trial-nav">
      <button className="secondary" disabled={client.busy || !pairs.length} onClick={() => save()}>Review votes</button>
      <button className="secondary" disabled={client.busy} onClick={() => save('A')}>Keep A</button>
      <button className="primary" disabled={client.busy || !evaluatePanel(pairs, a, b).qualifies}
        onClick={() => save('B')}>Select B for repeat</button>
    </div>}
  </div>
}

export function Panel({ client, run, open }: View & { open: Open }) {
  const group = client.book.trials.runs.filter(r => r.sku === run.sku && r.stage === 'T03' && r.comparisonId === run.comparisonId)
  const a = group.find(r => r.branch === 'A')
  const b = group.find(r => r.branch === 'B')
  if (!a || !b?.codes) return <p>Start separate T03 batches for A and B under one comparison ID.</p>
  if (run.id !== b.id) return <button className="secondary" onClick={() => open(b, 'panel')}>Compare with B · {b.version}</button>
  return <PanelReview key={b.revision} client={client} a={a} b={b}/>
}
