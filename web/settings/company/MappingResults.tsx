import type { MappingGroup, MappingPreview, MappingRow, SourceKind } from '../../../shared/mapping'
import { money } from '../../format'

const labels = { sale: 'Paid sales', bill: 'Supplier bills', batch: 'Completed batches' }
const value = (kind: SourceKind, total: number) =>
  kind === 'batch' ? total.toLocaleString('en-IN') + (total === 1 ? ' unit' : ' units') : money(total)

function Controls({ group }: { group: MappingGroup }) {
  return <div className="mapping-control">
    <h3>{labels[group.kind]}</h3>
    <strong>{value(group.kind, group.source.total)}</strong>
    <p>{group.source.count} {group.source.count === 1 ? 'record' : 'records'}</p>
    <dl>
      <dt>Candidates ({group.candidate.count})</dt><dd>{value(group.kind, group.candidate.total)}</dd>
      <dt>Unresolved ({group.unresolved.count})</dt><dd>{value(group.kind, group.unresolved.total)}</dd>
    </dl>
  </div>
}

function RecordRow({ row }: { row: MappingRow }) {
  return <li>
    <div className="mapping-line">
      <strong>{row.reference}</strong>
      <span>{value(row.kind, row.amount)}</span>
    </div>
    <p>{row.date || 'Date unknown'} · {row.siteCode || 'Site unresolved'}</p>
    <p className={row.reason ? 'needs-review' : 'candidate'}>
      {row.reason ? 'Unresolved · ' + row.reason :
        'Candidate · ' + (row.status === 'registered' ? 'GSTIN ' + row.gstin : 'Unregistered')}
    </p>
  </li>
}

export function MappingResults({ data }: { data: MappingPreview }) {
  return <>
    <div role="status">
      <strong>{data.companyName || 'No company recorded'}</strong>
      <p>{data.linked ? 'Candidates use site activities and registration on each record date. Refresh after changes. These matches need human review.' :
        'Record a company and link its brand before reviewing site matches.'}</p>
    </div>
    <div className="mapping-controls">
      {data.groups.map(group => <Controls key={group.kind} group={group}/>)}
    </div>
    {data.rows.length ? <ol className="mapping-records">
      {data.rows.map((row, index) => <RecordRow row={row} key={index}/>)}
    </ol> : <p>No paid sales, supplier bills or completed production to review.</p>}
  </>
}
