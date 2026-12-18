import { staffStorageKey } from '../staff-storage'
import { useRef, useState } from 'react'
import { dispatchBalances, unusedPieces } from '../../shared/transfer'
import { useMovementDraft } from './movementDraft'
import { TransferFields } from './TransferFields'
import { availableBakery, outletReceiptSchema, batchLocations, type BatchPlan, type OutletReceiptInput } from '../../shared/batches'
import { ApiError, dispatchBatch, receiveBatch } from '../api'
import { newId } from '../operation'

type Props = { ordinal?: number; pieces?: number[]; plan: BatchPlan; saved: () => void; initial?: number; dispatch?: boolean; expired?: boolean }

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
  const lock = useRef(false)
  async function submit(values: Omit<OutletReceiptInput, 'operationId'>) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      const input: OutletReceiptInput = pending ?? { ...values, operationId: newId() }
      keep(input)
      await saveMovement(key, dispatch ? dispatchBatch : receiveBatch, plan.number, input)
      saved()
    } catch (err) {
      warn(err instanceof ApiError ? err.message : 'Could not confirm stock movement. Retry the same entry.')
    } finally { keep(readPending(key)); wait(false); lock.current = false }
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

function MovementPreview({ state }: { state: ReturnType<typeof useMovementDraft> }) {
  const { input: { quantity }, limit, row } = state
  return <p className="batch-note" aria-live="polite">{row
    ? `Accept ${quantity} at the outlet · ${limit - quantity} still pending on dispatch #${row.ordinal}`
    : `Send ${quantity} to the outlet · ${limit - quantity} left to dispatch from the bakery`}</p>
}

export function OutletReceiptForm(props: Props) {
  const { plan, initial, dispatch, pieces, ordinal } = props
  const { pending, busy, error, submit } = useReceipt(props)
  const limit = dispatch ? availableBakery(plan) : batchLocations(plan).transit
  const state = useMovementDraft({ number: plan.number, initial, limit, pieces, ordinal,
    ...(dispatch ? { available: unusedPieces(plan) } : { rows: dispatchBalances(plan) }) })
  if (props.expired && !pending) return <TransferError message={error} refresh={props.saved}/>
  const ready = !!pending || (state.valid && !props.expired)
  return <section className="batch-details">
    <h3>{dispatch ? 'Bakery dispatch' : 'Outlet receiving'}</h3>
    {!pending && limit <= 0 && <p>{dispatch
      ? 'No bakery units available to send.' : 'No units in transit. The bakery must dispatch products first.'}</p>}
    {(limit > 0 || pending) && <form onSubmit={event => { event.preventDefault(); if (ready) void submit({ ...state.input, expectedRemaining: state.limit }) }}>
      <TransferFields dispatch={dispatch} state={state} pending={pending} disabled={busy}
        label={dispatch ? 'Units sent to outlet' : 'Units received at outlet'}/>
      {!pending && ready && <MovementPreview state={state}/>}
      <button className="secondary" disabled={busy || !ready}>
        {busy ? 'Saving…' : pending ? (dispatch ? 'Retry dispatch' : 'Retry receipt') :
          (dispatch ? 'Confirm dispatch' : 'Confirm outlet receipt')}
      </button>
    </form>}
    <TransferError message={error} refresh={!pending ? props.saved : undefined}/>
  </section>
}
