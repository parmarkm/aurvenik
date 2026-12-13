import { useCallback, useEffect, useState } from 'react'
import type { MaterialTotal } from '../../shared/materials'
import { getMaterials } from '../api'
import { MaterialReceiptForm } from './MaterialReceiptForm'
import './materials.css'

export function materialQuantity(quantity: number, kind: MaterialTotal['kind']) {
  return quantity.toLocaleString('en-IN') + (kind === 'ingredient' ? ' g' : ' units')
}

export function useMaterialTotals() {
  const [rows, setRows] = useState<MaterialTotal[]>()
  const [failed, fail] = useState(false)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    let active = true
    fail(false)
    getMaterials().then(result => { if (active) setRows(result) })
      .catch(() => { if (active) fail(true) })
    return () => { active = false }
  }, [revision])
  return { rows, failed, refresh }
}

function Totals({ rows }: { rows: MaterialTotal[] }) {
  if (!rows.length) return <p>No material receipts recorded.</p>
  return <table className="workspace-table materials-table">
    <thead><tr><th scope="col">Material</th><th scope="col">Type</th><th scope="col">Received total</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.kind + ':' + row.key}>
      <th scope="row">{row.name}</th><td>{row.kind}</td><td>{materialQuantity(row.quantity, row.kind)}</td>
    </tr>)}</tbody>
  </table>
}

export function Materials() {
  const { rows, failed, refresh } = useMaterialTotals()
  const [message, notify] = useState('')
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack">
    <header><h1>Materials</h1><p>Record ingredients and packaging received by the bakery.</p></header>
    <section className="workspace-card">
      <h2>Record a delivery</h2>
      <MaterialReceiptForm saved={name => { notify(name + ' receipt recorded.'); refresh() }}/>
      {message && <p className="workspace-status" role="status">{message}</p>}
    </section>
    <section className="workspace-card">
      <h2>Recorded receipts</h2>
      {failed ? <p className="workspace-error" role="alert">Could not load receipts. <button className="secondary" onClick={refresh}>Retry</button></p> :
        rows ? <div className="workspace-table-scroll"><Totals rows={rows}/></div> : <p role="status">Loading receipts…</p>}
    </section>
  </div></main>
}
