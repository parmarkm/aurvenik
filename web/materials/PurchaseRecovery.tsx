import { useState } from 'react'
import type { Purchasing } from './usePurchasing'

export function PurchaseRecovery({ pending, busy, save }: Purchasing) {
  const [error, warn] = useState('')
  if (!pending) return error ? <p role="alert" className="workspace-error">{error}</p> : null
  async function retry() {
    if (!pending) return
    warn('')
    try { await save(pending) }
    catch (error) { warn(error instanceof Error ? error.message : 'Refresh to check the purchase.') }
  }
  return <div className="workspace-error material-line" role="alert">
    <span>{error || 'Save unconfirmed'} · {pending.action} {'supplier' in pending && pending.supplier}</span>
    <button className="secondary" disabled={busy} onClick={() => void retry()}>Retry pending purchase</button>
  </div>
}
