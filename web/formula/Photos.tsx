import type { StudioClient } from '../studioClient'
import { Choice, Order } from './Fields'

type Props = { client: StudioClient; ids: string[]; set: (ids: string[]) => void; stepId?: string }

export function Photo({ client, id }: { client: StudioClient; id: string }) {
  const file = client.book.evidence.find(e => e.id === id)
  if (!file) return <p>Attachment unavailable</p>
  return <a href={client.file(id)} target="_blank" rel="noreferrer">
    {file.type.startsWith('image/') && <img src={client.file(id)} alt={file.caption} loading="lazy"/>}
    <span>{file.caption} · {file.source}</span>
  </a>
}

export function Photos({ client, ids, set, stepId }: Props) {
  const others = client.book.evidence.filter(e => !e.runId && !ids.includes(e.id))
  const add = (id: string) => id && set([...ids, id])
  return <div className="formula-photos">
    {ids.map((id, i) => <figure key={id}>
      <Photo client={client} id={id}/>
      <Order rows={ids} set={set} index={i} label={'photo ' + (i + 1)}/>
    </figure>)}
    <div className="workspace-fields">
      <button className="secondary" disabled={client.busy} onClick={() => client.attach({ stepId }, add)}>
        {stepId ? 'Add step picture' : 'Add cover or reference'}
      </button>
      {!!others.length && <Choice label="Reuse saved file" value="" set={add}>
        <option value="">Choose an attachment</option>
        {others.map(e => <option key={e.id} value={e.id}>{e.caption} · {e.source}</option>)}
      </Choice>}
    </div>
  </div>
}
