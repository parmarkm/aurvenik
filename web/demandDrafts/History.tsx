import type { DemandDraftView, DemandDraftRow } from '../../shared/demandDrafts'
import { businessDate, time } from '../format'
import { inr } from '../rupee'

export type DraftSelection = { row: DemandDraftRow; action: 'clear' | 'return' }

function status(row: DemandDraftRow) {
  if (!row.resolution) return 'Pending clearance'
  return row.resolution.action === 'clear' ? 'Cleared' : 'Returned'
}

export function DraftHistory({ view, review, filter }: {
  view: DemandDraftView; review: (selection: DraftSelection) => void; filter?: 'clear' | 'return'
}) {
  const rows = filter ? view.rows.filter(row => !row.resolution) : view.rows
  return <section className="workspace-card workspace-stack">
    <h2>Demand draft register</h2>
    {rows.length === 0 && <p>{filter ? 'No drafts pending clearance.' : 'No demand drafts recorded.'}</p>}
    <ul className="books-list">{rows.map(row => {
      const { received, resolution } = row
      return <li key={received.id}>
        <div><strong>{received.number} · {inr(received.amount)}</strong>
          <p>{received.bank} · {received.reference}</p>
          <p>{status(row)} · {businessDate(resolution?.at ?? received.at)} · {time(resolution?.at ?? received.at)} IST · {resolution?.actor ?? received.actor}</p>
          {resolution?.action === 'clear' && <p>Bank account {resolution.account}</p>}
          {resolution?.action === 'return' && <p>{resolution.reason}</p>}
        </div>
        {!resolution && <div className="actions">
          {filter !== 'return' && <button className="secondary" onClick={() => review({ row, action: 'clear' })}>Clear draft</button>}
          {filter !== 'clear' && <button className="secondary" onClick={() => review({ row, action: 'return' })}>Return draft</button>}
        </div>}
      </li>
    })}</ul>
  </section>
}
