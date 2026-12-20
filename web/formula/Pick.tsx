import { previewPick, type Formula, type PickRow } from '../../shared/formula'
import { formatQuantity } from '../../shared/supply'

type Props = { formula: Formula; units: number; stock?: Record<string, number> }

function Row({ row: r, stock }: { row: PickRow; stock: boolean }) {
  const show = (n?: number) => n === undefined ? 'Unknown' : r.unit === 'mg' ?
    formatQuantity(n, 'ingredient') : n + ' ' + r.unit
  return <tr>
    <th>{r.material} {stock && (r.code || '· Unmatched')}</th>
    <td>{show(r.prepared)}</td><td>{r.recoveryBps / 100}%</td><td>{show(r.gross)}</td>
    <td>{show(r.allowance)}</td><td>{show(r.extra)}</td><td>{show(r.reserve)}</td>
    <td>{show(r.required)}</td>
    {stock && <>
      <td>{show(r.available)}</td><td>{show(r.shortage)}</td>
      <td>{r.available === undefined ? 'Unknown' : r.packs + ' × ' + show(r.pack)}</td>
      <td>{r.referenceGross && show(r.referencePrepared) + ' / ' + show(r.referenceGross)}</td>
    </>}
  </tr>
}

export function Pick({ formula, units, stock }: Props) {
  let rows
  try { rows = previewPick(formula, units, stock) }
  catch (error) { return <p role="alert" className="workspace-error">{(error as Error).message}</p> }
  return <section>
    <h3>Raw requirements · {units} units</h3>
    {stock && <p>Gross pick uses recovery. Working extras and reserve stay separate from consumption.
      Match a material to see usable site stock, shortages and packs.</p>}
    <div className="workspace-table-scroll">
      <table className="workspace-table formula-pick">
        <thead><tr><th>Material</th><th>Prepared</th><th>Recovery</th><th>Gross</th><th>Allowance</th>
          <th>Extra</th><th>Reserve</th><th>Total pick</th>
          {stock && <><th>Usable</th><th>Shortage</th><th>Buy</th><th>Source base / gross</th></>}
        </tr></thead>
        <tbody>{rows.map((row, i) => <Row key={i} row={row} stock={!!stock}/>)}</tbody>
      </table>
    </div>
    {!rows.length && <p>Add an ingredient to estimate a pick.</p>}
  </section>
}
