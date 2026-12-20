import { useState } from 'react'
import type { InventoryMovement, InventoryReview, InventoryView } from '../../shared/inventory'
import { businessDate, money, receiptNumber, time } from '../format'
import { netAmount, type StockLot } from './stockBook'
import { materialQuantity, signed } from './stockAction'

function recorded(at: string, actor: string) {
  return actor + ' · ' + businessDate(at) + ' · ' + time(at) + ' IST'
}

export function ReportDetails({ report, lots }: { report: InventoryReview; lots: StockLot[] }) {
  const { name, kind, quantity, action, expected, at, actor, reason } = report
  return <div className="material-record">
    <strong>{name} · {kind}</strong>
    <div>{action === 'count' ? 'Counted ' : 'For disposal '}{materialQuantity(quantity, kind)}</div>
    {action === 'count' && <p>Expected {materialQuantity(expected, kind)} · Difference {signed(quantity - expected, kind)}</p>}
    {report.heldPicks?.map(({ receiptId, quantity, lot: site }) => {
      if (site) return <p key={receiptId}>Site lot {site} · {materialQuantity(quantity, kind)}</p>
      const lot = lots.find(row => row.line.receiptId === receiptId)
      return lot && <p key={receiptId}>{lot.bill.supplier} · {lot.bill.invoiceNumber}
        {lot.line.lot && ' · Lot ' + lot.line.lot} · {materialQuantity(quantity, kind)}</p>
    })}
    <div>{reason}</div>
    <p>Reported by {recorded(at, actor)}</p>
  </div>
}

const titles = { return: 'Supplier return', receipt: 'Delivery', use: 'Production', adjustment: 'Count adjustment', disposal: 'Disposal' }

type LotIndex = Map<string, StockLot>

function References({ row, index }: { row: InventoryMovement; index: LotIndex }) {
  const picks = row.receiptId ? [{ receiptId: row.receiptId, quantity: row.quantity, lot: undefined }] : row.picks
  return picks?.map(({ receiptId, quantity, lot: site }) => {
    if (site) return <p key={receiptId}>Site lot {site} · {materialQuantity(quantity, row.kind)}</p>
    const lot = index.get(receiptId)
    if (!lot) return null
    const { line, bill } = lot
    return <p key={receiptId}>
      {bill.supplier} · {bill.invoiceNumber}{line.lot && ' · Lot ' + line.lot} · {materialQuantity(quantity, line.kind)}
      {' · '}{money(netAmount(line, quantity))} before tax
    </p>
  })
}

function Movement({ row, index }: { row: InventoryMovement; index: LotIndex }) {
  const trial = row.trialAction === 'issue' ? 'Trial issue' : row.trialAction === 'return' ? 'Safe trial return' : undefined
  return <li className="material-record">
    <div className="material-line">
      <strong>{row.name} · {row.kind}</strong>
      <b>{signed(row.quantity, row.kind)}</b>
    </div>
    {row.sale ? <div>Receipt {receiptNumber(row.sale.receipt)} · {row.sale.quantity} × {row.sale.name} · Recipe v{row.sale.recipeRevision}</div>
      : <div>{row.issueId ? 'Stock issued' : trial ?? titles[row.type]}{row.batch && ' · Batch ' + receiptNumber(row.batch)}</div>}
    <References row={row} index={index}/>
    {row.reason && <div>{row.reason}</div>}
    <p>{recorded(row.at, row.actor)}</p>
  </li>
}

function Movements({ rows, lots }: { rows: InventoryMovement[]; lots: StockLot[] }) {
  const lookup = new Map(lots.map(lot => [lot.line.receiptId, lot]))
  const [limit, more] = useState(20)
  if (!rows.length) return <p>No stock movements recorded.</p>
  return <>
    <ul>{rows.slice(0, limit).map((row, index) => <Movement key={index} row={row} index={lookup}/>)}</ul>
    {rows.length > limit && <button className="secondary" onClick={() => more(limit + 20)}>More movements</button>}
  </>
}

function Decisions({ rows, lots }: { rows: InventoryReview[]; lots: StockLot[] }) {
  const [limit, more] = useState(20)
  if (!rows.length) return <p>No reports reviewed yet.</p>
  return <>
    <ul>{rows.slice(0, limit).map(report => <li key={report.operationId}>
      <ReportDetails report={report} lots={lots}/>
      {report.reviewedAt && report.reviewer && <p>
        {report.status === 'approved' ? 'Approved' : 'Rejected'} by {recorded(report.reviewedAt, report.reviewer)}
      </p>}
    </li>)}</ul>
    {rows.length > limit && <button className="secondary" onClick={() => more(limit + 20)}>More reports</button>}
  </>
}

export function MaterialHistory({ view, lots }: { view: InventoryView; lots: StockLot[] }) {
  const [reports, show] = useState(false)
  return <div className="material-history">
    <div className="material-tools">
      <button className="secondary" aria-pressed={!reports} onClick={() => show(false)}>Movements</button>
      <button className="secondary" aria-pressed={reports} onClick={() => show(true)}>Reviewed reports</button>
    </div>
    {reports ? <Decisions lots={lots} rows={view.reviews.filter(row => row.status !== 'pending')}/> : <Movements rows={view.movements} lots={lots}/>}
  </div>
}
