import { useState } from 'react'
import type { MaterialItem } from '../../../shared/materialCatalog'
import type { TraceBatch } from '../../../shared/materialTrace'
import { businessDate } from '../../format'
import { materialQuantity } from '../stockAction'

type Kind = MaterialItem['kind']
type Props = { batch: TraceBatch; kind: Kind }

function usageLabel({ batch, kind }: Props) {
  if (batch.used !== undefined) return materialQuantity(batch.used, kind) + ' used'
  if (batch.plannedNeed === undefined) return 'No yield on this plan · usage untracked'
  if (batch.started || batch.produced) return 'No deduction recorded'
  return materialQuantity(batch.plannedNeed, kind) + ' planned'
}

function stage(batch: TraceBatch) {
  if (batch.expired) return 'Expired'
  if (batch.produced) return 'Completed'
  return batch.stage ?? (batch.started ? 'In progress' : 'Planned')
}

function Count({ batch }: { batch: TraceBatch }) {
  const values = [
    ['Produced', batch.produced], ['Dispatched', batch.dispatched], ['Received', batch.received],
    ['Bakery', batch.bakery], ['In transit', batch.transit], ['Outlet', batch.outlet],
    ['Reserved', batch.reserved], ['Sold', batch.sold], ['Waste', batch.waste],
  ]
  return <dl>{values.map(([name, value]) => <div key={name}>
    <dt>{name}</dt><dd>{value}</dd>
  </div>)}</dl>
}

function Exceptions({ batch }: { batch: TraceBatch }) {
  const { shortages, pendingWaste } = batch
  const missing = shortages && shortages.bakery.missing + shortages.outlet.missing
  const pending = shortages && shortages.bakery.pending + shortages.outlet.pending
  return <>
    {!!pendingWaste && <p>{pendingWaste} awaiting waste approval.</p>}
    {!!pending && <p>{pending} held for shortage review.</p>}
    {!!missing && <p>{missing} confirmed missing.</p>}
  </>
}

function TraceRow({ batch, kind }: Props) {
  return <details>
    <summary className="workspace-disclosure">
      <strong>Batch #{batch.number} · {batch.name}</strong>
      <span className="trace-stage" data-expired={batch.expired}>{stage(batch)}</span>
      <span className="trace-use">{usageLabel({ batch, kind })}</span>
    </summary>
    <p>Recipe v{batch.recipeRevision} · {batch.planned} planned{batch.started && ' · ' + batch.started + ' started'}</p>
    {batch.manufactured && batch.expiry && <>
      <p>Made {businessDate(batch.manufactured)} · {batch.expired ? 'Expired' : 'Expires'} {businessDate(batch.expiry)}</p>
      <Count batch={batch}/>
      <strong>{batch.availableOutlet} available to sell · {batch.availableBakery} available to send</strong>
      <Exceptions batch={batch}/>
    </>}
  </details>
}

export function TraceBatches({ batches, kind }: { batches: TraceBatch[]; kind: Kind }) {
  const [limit, show] = useState(8)
  return <>
    {batches.slice(0, limit).map(batch => <TraceRow key={batch.number} batch={batch} kind={kind}/>)}
    {batches.length > limit && <button type="button" className="secondary" onClick={() => show(limit + 8)}>Show older batches</button>}
  </>
}
