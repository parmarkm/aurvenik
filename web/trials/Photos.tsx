import { useState } from 'react'
import type { StudioClient } from '../studioClient'
import { Check, stamp } from './fields'
import type { View } from './model'

type Photo = { client: StudioClient; id: string; title?: string }

export function Photo({ client, id, title }: Photo) {
  const evidence = client.book.evidence.find(row => row.id === id)
  const url = client.file(id)
  const caption = title ?? evidence?.caption ?? 'Reference illustration'
  const pdf = evidence?.type === 'application/pdf'
  return <figure>
    <a href={url} target="_blank" rel="noopener noreferrer">
      {pdf ? 'Open PDF' : <img alt={caption} src={url}/>}
    </a>
    <figcaption>{caption}{evidence?.angle && ' · ' + evidence.angle}
      {evidence?.ruler && ' · ruler'}{evidence?.batchId && ' · ' + evidence.batchId}
    </figcaption>
  </figure>
}

export function Photos({ client, ids }: { client: StudioClient; ids?: string[] }) {
  return ids?.length ? <div className="trial-photos">{ids.map(id => <Photo key={id} client={client} id={id}/>)}</div> : null
}

export function Attach({ client, run, stepId }: View & { stepId?: string }) {
  const [checked, set] = useState<string[]>([])
  const target = { runId: run.id, batchId: run.batchId, stepId }
  const files = client.book.evidence.filter(item => item.runId === run.id && item.stepId === stepId)
  return <div className="workspace-stack">
    <div className="trial-line">
      <h3>Actual evidence</h3>
      <button className="secondary" type="button" disabled={client.busy}
        onClick={() => client.attach(target, id => set(old => [...old, id]))}>Add photo</button>
    </div>
    {files.length > 0 && <div className="trial-photos">{files.map(item => <div key={item.id}>
      <Photo client={client} id={item.id}/>
      <small>{item.actor} · {stamp(item.at)}</small>
      <Check name="photos" label={'Include ' + item.caption} value={item.id} checked={checked.includes(item.id)}
        onChange={e => set(e.target.checked ? [...checked, item.id] : checked.filter(id => id !== item.id))}/>
    </div>)}</div>}
  </div>
}
