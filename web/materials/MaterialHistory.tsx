import { useState } from 'react'
import type { InventoryMovement, InventoryReview, InventoryView } from '../../shared/inventory'
import { businessDate, receiptNumber, time } from '../format'
import { materialQuantity, signed } from './stockAction'

function recorded(at: string, actor: string) {
  return actor + ' · ' + businessDate(at) + ' · ' + time(at) + ' IST'
}

export function ReportDetails({ report }: { report: InventoryReview }) {
  const { name, kind, quantity, action, expected, at, actor, reason } = report
  return <div className="material-record">
    <strong>{name} · {kind}</strong>
    <div>{action === 'count' ? 'Counted ' : 'For disposal '}{materialQuantity(quantity, kind)}</div>
    {action === 'count' && <p>Expected {materialQuantity(expected, kind)} · Difference {signed(quantity - expected, kind)}</p>}
    <div>{reason}</div>
    <p>Reported by {recorded(at, actor)}</p>
  </div>
}

const titles = { receipt: 'Delivery', use: 'Production', adjustment: 'Count adjustment', disposal: 'Disposal' }

function Movement({ row }: { row: InventoryMovement }) {
  return <li className="material-record">
    <div className="material-line">
      <strong>{row.name} · {row.kind}</strong>
      <b>{signed(row.quantity, row.kind)}</b>
    </div>
    <div>{titles[row.type]}{row.batch && ' · Batch ' + receiptNumber(row.batch)}</div>
    {row.reason && <div>{row.reason}</div>}
    <p>{recorded(row.at, row.actor)}</p>
  </li>
}

function Movements({ rows }: { rows: InventoryMovement[] }) {
  const [limit, more] = useState(20)
  if (!rows.length) return <p>No stock movements recorded.</p>
  return <>
    <ul>{rows.slice(0, limit).map((row, index) => <Movement key={index} row={row}/>)}</ul>
    {rows.length > limit && <button className="secondary" onClick={() => more(limit + 20)}>More movements</button>}
  </>
}

function Decisions({ rows }: { rows: InventoryReview[] }) {
  const [limit, more] = useState(20)
  if (!rows.length) return <p>No reports reviewed yet.</p>
  return <>
    <ul>{rows.slice(0, limit).map(report => <li key={report.operationId}>
      <ReportDetails report={report}/>
      {report.reviewedAt && report.reviewer && <p>
        {report.status === 'approved' ? 'Approved' : 'Rejected'} by {recorded(report.reviewedAt, report.reviewer)}
      </p>}
    </li>)}</ul>
    {rows.length > limit && <button className="secondary" onClick={() => more(limit + 20)}>More reports</button>}
  </>
}

export function MaterialHistory({ view }: { view: InventoryView }) {
  const [reports, show] = useState(false)
  return <div className="material-history">
    <div className="material-tools">
      <button className="secondary" aria-pressed={!reports} onClick={() => show(false)}>Movements</button>
      <button className="secondary" aria-pressed={reports} onClick={() => show(true)}>Reviewed reports</button>
    </div>
    {reports ? <Decisions rows={view.reviews.filter(row => row.status !== 'pending')}/> : <Movements rows={view.movements}/>}
  </div>
}
