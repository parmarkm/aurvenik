import { useCallback, useEffect, useRef, useState } from 'react'
import type { MaterialTotal } from '../../shared/materials'
import { getMaterials } from '../api'
import { MaterialReceiptForm, useDelivery } from './MaterialReceiptForm'
import { Inventory } from './Inventory'
import { useInventory } from './useInventory'
import './materials.css'

export { materialQuantity } from './stockAction'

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

export function Materials() {
  const { view, failed, refresh, set } = useInventory()
  const [message, notify] = useState('')
  const delivery = useDelivery(name => { notify(name + ' receipt recorded.'); refresh() })
  const form = useRef<HTMLElement>(null)
  function receive(text: string) {
    delivery.fill(text)
    form.current?.scrollIntoView({ block: 'start' })
  }
  return <main className="workspace-scroll"><div className="workspace-page workspace-stack">
    <header><h1>Materials</h1><p>Receive ingredients and packaging, count stock and check usage.</p></header>
    <section ref={form} className="workspace-card">
      <h2>Record a delivery</h2>
      <MaterialReceiptForm form={delivery}/>
      {message && <p className="workspace-status" role="status">{message}</p>}
    </section>
    {failed ? <p className="workspace-error" role="alert">
      Could not load stock. <button className="secondary" onClick={refresh}>Retry</button>
    </p> : view ? <Inventory receive={receive} view={view} saved={set} refresh={refresh}/> : <p role="status">Loading inventory…</p>}
  </div></main>
}
