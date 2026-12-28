import { useState, type FormEvent } from 'react'
import { gatewayTest, type GatewayResult } from '../../../shared/paymentSettings/simulator'
import { request } from '../../request'
import { inr } from '../../rupee'

function useGatewayTest() {
  const [result, show] = useState<GatewayResult>()
  const [error, explain] = useState('')
  const [busy, set] = useState(false)
  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    const input = gatewayTest.parse({ method: fields.get('method'), outcome: fields.get('outcome') })
    set(true)
    show(undefined)
    explain('')
    try { show(await request<GatewayResult>('/api/settings/payments/simulate', input)) }
    catch (cause) { explain(cause instanceof Error ? cause.message : 'Gateway test failed.') }
    finally { set(false) }
  }
  return { result, error, busy, run }
}

export function GatewayTest({ focus }: { focus: boolean }) {
  const { result, error, busy, run } = useGatewayTest()
  return <form className="workspace-card workspace-stack" onSubmit={run}>
    <h3>Simulated gateway test</h3>
    <p>Rehearse a fictional ₹1.00 payment and inspect its status.</p>
    <label className="workspace-label">Test method<select name="method" className="workspace-control">
      <option value="upi">UPI</option><option value="card">Card</option>
    </select></label>
    <label className="workspace-label">Test outcome<select name="outcome" className="workspace-control">
      <option value="confirmed">Confirmed</option><option value="pending">Pending</option><option value="failed">Failed</option>
    </select></label>
    <button className="secondary" disabled={busy} autoFocus={focus}>{busy ? 'Testing…' : 'Run gateway test'}</button>
    {error && <p role="alert">{error}</p>}
    {result && <p role="status">{result.method.toUpperCase()} · {inr(result.amount)} · {result.statuses.join(' → ')}</p>}
  </form>
}
