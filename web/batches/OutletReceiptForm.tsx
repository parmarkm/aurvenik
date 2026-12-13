import { useState } from 'react'
import { outletReceiptSchema, receivedUnits, type BatchPlan, type OutletReceiptInput } from '../../shared/batches'
import { ApiError, receiveBatch } from '../api'
import { newId } from '../operation'

type Props = { plan: BatchPlan; saved: (plan: BatchPlan) => void; initial?: number }

function readPending(key: string) {
  try { return outletReceiptSchema.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null')) }
  catch { return undefined }
}

function useReceipt({ plan, saved }: Props) {
  const key = 'aurvenik.outlet-receipt.v1.' + plan.number
  const [pending, keep] = useState(() => readPending(key))
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function submit(quantity: number) {
    if (busy) return
    wait(true)
    warn('')
    try {
      const input: OutletReceiptInput = pending ?? { quantity, operationId: newId() }
      sessionStorage.setItem(key, JSON.stringify(input))
      keep(input)
      const updated = await receiveBatch(plan.number, input)
      sessionStorage.removeItem(key)
      keep(undefined)
      saved(updated)
    } catch (err) {
      if (err instanceof ApiError && [400, 409].includes(err.status)) {
        sessionStorage.removeItem(key)
        keep(undefined)
      }
      warn(err instanceof ApiError ? err.message : 'Could not confirm receipt. Retry the same receipt.')
    } finally { wait(false) }
  }
  return { pending, busy, error, submit }
}

export function OutletReceiptForm(props: Props) {
  const { plan, initial } = props
  const [quantity, change] = useState(initial === undefined ? '' : String(initial))
  const { pending, busy, error, submit } = useReceipt(props)
  const outlet = receivedUnits(plan)
  const remaining = (plan.output?.quantity ?? 0) - outlet
  const units = Number(quantity)
  const valid = Number.isInteger(units) && units >= 1 && units <= remaining
  return <section className="batch-details">
    <h3>Outlet receiving</h3>
    <p>{remaining} in bakery · {outlet} received at outlet</p>
    {(remaining > 0 || pending) && <form onSubmit={event => { event.preventDefault(); void submit(units) }}>
      <label>Units received at outlet
        <input type="number" min="1" max={pending?.quantity ?? remaining} required
          disabled={busy || !!pending} value={pending?.quantity ?? quantity} onChange={event => change(event.target.value)}/>
      </label>
      <button className="secondary" disabled={busy || (!pending && !valid)}>
        {busy ? 'Receiving…' : pending ? 'Retry receipt' : 'Confirm outlet receipt'}
      </button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </section>
}
