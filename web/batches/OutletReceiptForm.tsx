import { staffStorageKey } from '../staff-storage'
import { useState } from 'react'
import { availableBakery, outletReceiptSchema, batchLocations, type BatchPlan, type OutletReceiptInput } from '../../shared/batches'
import { ApiError, dispatchBatch, receiveBatch } from '../api'
import { newId } from '../operation'

type Props = { plan: BatchPlan; saved: () => void; initial?: number; dispatch?: boolean; expired?: boolean }

function movementKey(number: number, dispatch?: boolean) {
  return staffStorageKey('aurvenik.' + (dispatch ? 'dispatch.v1.' : 'outlet-receipt.v1.') + number)
}

export function unconfirmedMovement(number: number, dispatch: boolean) {
  return !!readPending(movementKey(number, dispatch))
}

function readPending(key: string) {
  try { return outletReceiptSchema.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null')) }
  catch { return undefined }
}

async function saveMovement(key: string, send: typeof receiveBatch, number: number, input: OutletReceiptInput) {
  sessionStorage.setItem(key, JSON.stringify(input))
  try {
    await send(number, input)
    sessionStorage.removeItem(key)
  } catch (err) {
    if (err instanceof ApiError && [400, 409].includes(err.status)) sessionStorage.removeItem(key)
    throw err
  }
}

function useReceipt({ plan, saved, dispatch }: Props) {
  const key = movementKey(plan.number, dispatch)
  const [pending, keep] = useState(() => readPending(key))
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  async function submit(quantity: number) {
    if (busy) return
    wait(true)
    warn('')
    try {
      const input: OutletReceiptInput = pending ?? { quantity, operationId: newId() }
      keep(input)
      await saveMovement(key, dispatch ? dispatchBatch : receiveBatch, plan.number, input)
      saved()
    } catch (err) {
      warn(err instanceof ApiError ? err.message : 'Could not confirm stock movement. Retry the same entry.')
    } finally { keep(readPending(key)); wait(false) }
  }
  return { pending, busy, error, submit }
}

function TransferError({ message, refresh }: { message: string; refresh?: () => void }) {
  if (!message) return null
  return <>
    <p role="alert">{message}</p>
    {refresh && <button type="button" className="secondary" onClick={refresh}>Refresh transfers</button>}
  </>
}

export function OutletReceiptForm(props: Props) {
  const { plan, initial } = props
  const [quantity, change] = useState(initial === undefined ? '' : String(initial))
  const { pending, busy, error, submit } = useReceipt(props)
  // A reply can be lost just before midnight. Resolve the original movement,
  // but never start a new normal dispatch or receipt after expiry.
  if (props.expired && !pending) return <TransferError message={error} refresh={props.saved}/>
  const remaining = props.dispatch ? availableBakery(plan) : batchLocations(plan).transit
  const units = Number(quantity)
  const valid = !props.expired && Number.isInteger(units) && units >= 1 && units <= remaining
  return <section className="batch-details">
    <h3>{props.dispatch ? 'Bakery dispatch' : 'Outlet receiving'}</h3>
    {!pending && remaining <= 0 && <p>{props.dispatch
      ? 'No bakery units available to send.' : 'No units in transit. Receive stock after a bakery dispatch.'}</p>}
    {(remaining > 0 || pending) && <form onSubmit={event => { event.preventDefault(); if (pending || valid) void submit(units) }}>
      <label>{props.dispatch ? 'Units sent to outlet' : 'Units received at outlet'}
        <input type="number" min="1" max={pending?.quantity ?? remaining} required
          disabled={busy || !!pending} value={pending?.quantity ?? quantity} onChange={event => change(event.target.value)}/>
      </label>
      <button className="secondary" disabled={busy || (!pending && !valid)}>
        {busy ? 'Saving…' : pending ? (props.dispatch ? 'Retry dispatch' : 'Retry receipt') :
          (props.dispatch ? 'Confirm dispatch' : 'Confirm outlet receipt')}
      </button>
    </form>}
    <TransferError message={error} refresh={!pending ? props.saved : undefined}/>
  </section>
}
