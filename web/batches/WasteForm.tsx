import { TransferFields } from './TransferFields'
import { useMovementDraft } from './movementDraft'
import type { DispatchBalance } from '../../shared/transfer'
import { useRef, useState } from 'react'
import { wasteInputSchema, wasteLocation, type WasteInput, type WasteLocation } from '../../shared/waste'
import { ApiError, reportWaste } from '../api'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'
import { WastePhoto } from './WastePhoto'

type Pending = { location: WasteLocation; input: WasteInput }

function restore(key: string, expired: boolean): Pending | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? '{}')
    const input = wasteInputSchema.parse(data.input)
    if (!!input.expiredTransfer !== expired) return
    return { location: wasteLocation.parse(data.location), input }
  } catch { return undefined }
}

async function saveReport(key: string, number: number, data: Pending) {
  sessionStorage.setItem(key, JSON.stringify(data))
  try {
    await reportWaste(number, data.location, data.input)
    sessionStorage.removeItem(key)
  } catch (err) {
    if (err instanceof ApiError && [400, 409, 413].includes(err.status)) sessionStorage.removeItem(key)
    throw err
  }
}

function useReport(number: number, saved: () => void, expired: boolean) {
  const prefix = expired ? 'aurvenik.expired-transfer.v1.' : 'aurvenik.waste.v1.'
  const key = staffStorageKey(prefix + number)
  const [pending, keep] = useState(() => restore(key, expired))
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function send(data: Pending) {
    if (lock.current) return false
    lock.current = true
    wait(true)
    warn('')
    try {
      await saveReport(key, number, data)
      saved()
      return true
    } catch (err) {
      warn(err instanceof ApiError ? err.message : 'Could not confirm the report. Retry the same entry.')
      return false
    } finally { keep(restore(key, expired)); lock.current = false; wait(false) }
  }
  return { pending, busy, error, send }
}

type Props = {
  rows?: DispatchBalance[]; ordinal?: number; pieces?: number[]
  number: number; initial?: number; initialLocation?: WasteLocation; initialReason?: string
  locations: WasteLocation[]; saved: () => void; expiredLimit?: number
}

function useWasteReport(props: Props) {
  const { number, locations, saved, initial, initialLocation, expiredLimit, rows, ordinal, pieces } = props
  const expired = expiredLimit !== undefined
  const { pending, busy, error, send } = useReport(number, saved, expired)
  const [location, setLocation] = useState(initialLocation ?? locations[0])
  const count = useMovementDraft({ number, initial, rows, ordinal, pieces, limit: expiredLimit ?? 999 })
  const [reason, setReason] = useState(expired ? 'Expired in transit' : props.initialReason ?? '')
  const [photo, setPhoto] = useState('')
  const disabled = busy || !!pending
  const ready = !!photo && !!reason.trim() && count.valid && locations.includes(location)
  async function submit() {
    if (!pending && !ready) return
    const data = pending ?? { location, input: {
      operationId: newId(), ...count.input, reason, photo: photo.split(',')[1],
      ...(expired && { expiredTransfer: true as const }),
    } }
    if (await send(data)) { count.reset(); setReason(''); setPhoto('') }
  }
  return { pending, busy, error, disabled, ready, submit, location, setLocation, count, reason, setReason, photo, setPhoto }
}

function destination(location: WasteLocation, expired: boolean) {
  if (expired) return location === 'bakery' ? 'Returned to bakery' : 'Arrived at outlet'
  return location === 'bakery' ? 'Bakery' : 'Outlet'
}

function WasteFields({ props, state }: { props: Props; state: ReturnType<typeof useWasteReport> }) {
  const { pending, disabled, location, setLocation, count, reason, setReason, photo, setPhoto } = state
  const expired = props.expiredLimit !== undefined
  return <>
    <label>{expired ? 'Transfer destination' : 'Waste location'}
      <select className="workspace-control" value={pending?.location ?? location} disabled={disabled}
        onChange={event => setLocation(wasteLocation.parse(event.target.value))}>
        {props.locations.map(value => <option key={value} value={value}>{destination(value, expired)}</option>)}
      </select>
    </label>
    {expired ? <TransferFields state={count} pending={pending?.input} disabled={disabled} label="Expired quantity"/>
      : <label>Waste quantity
        <input type="number" min="1" max={999} value={pending?.input.quantity ?? count.units}
          disabled={disabled} onChange={event => count.set(event.target.value)}/>
      </label>}
    <label>Reason<textarea aria-label="Reason" className="workspace-control" value={pending?.input.reason ?? reason} maxLength={240}
      disabled={disabled} onChange={event => setReason(event.target.value)}/></label>
    <WastePhoto photo={pending ? 'data:image/png;base64,' + pending.input.photo : photo} disabled={disabled} set={setPhoto}/>
  </>
}

function actionLabel(expired: boolean, retry: boolean) {
  if (expired) return retry ? 'Retry expired transfer' : 'Confirm expired transfer'
  return retry ? 'Retry waste report' : 'Submit waste for review'
}

export function WasteForm(props: Props) {
  const state = useWasteReport(props)
  const { pending, busy, error, ready, submit } = state
  const expired = props.expiredLimit !== undefined
  if (expired && pending && !props.locations.includes(pending.location)) {
    return <p role="alert">This pending transfer requires access to the {pending.location}. Ask the owner to review your duties.</p>
  }
  if (!pending && props.expiredLimit === 0) return error ? <p role="alert">{error}</p> : null
  return <form className="batch-details" onSubmit={event => { event.preventDefault(); void submit() }}>
    {expired && pending && <p className="workspace-error">Transfer unconfirmed. Retry the saved report to check it without moving the units twice.</p>}
    <WasteFields props={props} state={state}/>
    {expired && ready && !pending && <p className="batch-note">Hold {state.count.input.quantity} at the {state.location} and send the photo for waste review.</p>}
    <button className={expired ? 'primary' : 'secondary'} disabled={busy || (!pending && !ready)}>
      {busy ? 'Saving…' : actionLabel(expired, !!pending)}
    </button>
    {error && <p role="alert">{error}</p>}
  </form>
}
