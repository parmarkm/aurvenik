import { RefreshCw } from 'lucide-react'
import { materialQuantity } from '../materials/stockAction'
import type { compareMaterials, useMaterialCheck } from './useMaterialCheck'
import './materialCheck.css'

type Props = { check: ReturnType<typeof useMaterialCheck>; busy: boolean; fixed?: boolean }

function Requirements({ rows }: { rows: ReturnType<typeof compareMaterials> }) {
  return <dl>
    {rows.map(row => <div key={row.kind + ':' + row.key}>
      <dt>{row.name}</dt>
      <dd>{materialQuantity(row.quantity, row.kind)} needed · {materialQuantity(row.available, row.kind)} available</dd>
      {row.gap > 0 && <dd className="stock-gap">{materialQuantity(row.gap, row.kind)} short</dd>}
    </div>)}
  </dl>
}

function Shortage({ check, busy, fixed }: Props) {
  return <div className="shortage-decision">
    <p>{!fixed && 'Adjust units or wait for supplies. '}Choose Done to leave the plan pending.
      Proceeding records a shortage for review.</p>
    <label>Reason for proceeding
      <textarea rows={2} maxLength={240} required value={check.reason} disabled={busy}
        onChange={event => check.change(event.target.value)}/>
    </label>
  </div>
}

export function MaterialCheck({ check, busy, fixed }: Props) {
  if (!check.tracked) return null
  const { rows, failed, refresh, short } = check
  return <section className="material-check" aria-label="Stock to deduct">
    <header><h3>Stock to deduct</h3>
      <button type="button" className="secondary" onClick={refresh} disabled={busy || (!rows && !failed)}>
        <RefreshCw size={15}/>Refresh stock
      </button>
    </header>
    {failed ? <p role="alert">Stock unavailable. Check the connection and refresh.</p>
      : !rows ? <p role="status">Checking stock…</p> : !rows.length ? <p>Check the number of units.</p>
      : <Requirements rows={rows}/>}
    {check.blocked && <p role="alert">Held or expired stock cannot cover this shortage. Receive fresh supplies and refresh.</p>}
    {short && !check.blocked && <Shortage check={check} busy={busy} fixed={fixed}/>}
  </section>
}
