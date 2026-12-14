import { useRef, useState } from 'react'
import { wasteInputSchema, wasteLocation, type WasteInput, type WasteLocation } from '../../shared/waste'
import { ApiError, reportWaste } from '../api'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'
import { WastePhoto } from './WastePhoto'

type Pending = { location: WasteLocation; input: WasteInput }

function restore(key: string): Pending | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(key) ?? '{}')
    return { location: wasteLocation.parse(data.location), input: wasteInputSchema.parse(data.input) }
  } catch { return undefined }
}

function useReport(number: number, saved: () => void) {
  const key = staffStorageKey('aurvenik.waste.v1.' + number)
  const [pending, keep] = useState(() => restore(key))
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const lock = useRef(false)
  async function send(data: Pending) {
    if (lock.current) return false
    lock.current = true
    wait(true)
    warn('')
    try {
      sessionStorage.setItem(key, JSON.stringify(data))
      await reportWaste(number, data.location, data.input)
      sessionStorage.removeItem(key)
      saved()
      return true
    } catch (err) {
      if (err instanceof ApiError && [400, 409, 413].includes(err.status)) sessionStorage.removeItem(key)
      warn(err instanceof ApiError ? err.message : 'Could not confirm the report. Retry the same entry.')
      return false
    } finally { keep(restore(key)); lock.current = false; wait(false) }
  }
  return { pending, busy, error, send }
}

type Props = { number: number; initial?: number; initialLocation?: WasteLocation; locations: WasteLocation[]; saved: () => void }

function useWasteReport({ number, locations, saved, initial, initialLocation }: Props) {
  const { pending, busy, error, send } = useReport(number, saved)
  const [location, setLocation] = useState(initialLocation ?? locations[0])
  const [quantity, setQuantity] = useState(initial === undefined ? '' : String(initial))
  const [reason, setReason] = useState('')
  const [photo, setPhoto] = useState('')
  const disabled = busy || !!pending
  const ready = !!photo && !!reason.trim() && Number.isInteger(+quantity) && +quantity >= 1 && +quantity <= 999
  async function submit() {
    if (!pending && !ready) return
    const data = pending ?? { location, input: {
      operationId: newId(), quantity: +quantity, reason, photo: photo.split(',')[1],
    } }
    if (await send(data)) { setQuantity(''); setReason(''); setPhoto('') }
  }
  return { pending, busy, error, disabled, ready, submit, location, setLocation, quantity, setQuantity, reason, setReason, photo, setPhoto }
}

export function WasteForm(props: Props) {
  const { locations } = props
  const { pending, busy, error, disabled, ready, submit, location, setLocation, quantity, setQuantity, reason, setReason, photo, setPhoto } = useWasteReport(props)
  return <form className="batch-details" onSubmit={event => { event.preventDefault(); void submit() }}>
    <label>Waste location<select value={pending?.location ?? location} disabled={disabled}
      onChange={event => setLocation(wasteLocation.parse(event.target.value))}>
      {locations.map(value => <option key={value} value={value}>{value === 'bakery' ? 'Bakery' : 'Outlet'}</option>)}
    </select></label>
    <label>Waste quantity<input type="number" min="1" max="999" value={pending?.input.quantity ?? quantity}
      disabled={disabled} onChange={event => setQuantity(event.target.value)}/></label>
    <label>Reason<textarea value={pending?.input.reason ?? reason} maxLength={240}
      disabled={disabled} onChange={event => setReason(event.target.value)}/></label>
    <WastePhoto photo={pending ? 'data:image/png;base64,' + pending.input.photo : photo} disabled={disabled} set={setPhoto}/>
    <button className="secondary" disabled={busy || (!pending && !ready)}>
      {busy ? 'Saving…' : pending ? 'Retry waste report' : 'Submit waste for review'}
    </button>
    {error && <p role="alert">{error}</p>}
  </form>
}
