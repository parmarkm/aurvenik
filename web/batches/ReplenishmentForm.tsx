import { useRef, useState } from 'react'
import { replenishmentSchema, type ReplenishmentInput } from '../../shared/replenishment'
import { ApiError, requestReplenishment } from '../api'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'

type Props = { number: number; limit: number; initial?: number; onSaved?: () => void }

function pending(key: string) {
  try { return replenishmentSchema.parse(JSON.parse(sessionStorage.getItem(key) ?? 'null')) }
  catch { return undefined }
}

async function postRequest(key: string, number: number, quantity: number, retry?: ReplenishmentInput) {
  const input = retry ?? { operationId: newId(), quantity }
  sessionStorage.setItem(key, JSON.stringify(input))
  await requestReplenishment(number, input)
  sessionStorage.removeItem(key)
}

function requestFailure(key: string, err: unknown) {
  if (err instanceof ApiError && [400, 409].includes(err.status)) sessionStorage.removeItem(key)
  return { error: true, text: err instanceof ApiError ? err.message : 'Could not confirm the request. Retry the same entry.' }
}

function useRequest(number: number, onSaved?: () => void) {
  const key = staffStorageKey('aurvenik.replenishment.v1.' + number)
  const [retry, keep] = useState(() => pending(key))
  const [message, notify] = useState<{ error: boolean; text: string }>()
  const [busy, wait] = useState(false)
  const lock = useRef(false)
  async function send(quantity: number) {
    if (lock.current) return
    lock.current = true
    wait(true)
    notify(undefined)
    try {
      await postRequest(key, number, quantity, retry)
      notify({ error: false, text: 'Request recorded for the bakery.' })
      onSaved?.()
    } catch (err) {
      notify(requestFailure(key, err))
    } finally {
      keep(pending(key))
      lock.current = false
      wait(false)
    }
  }
  return { retry, message, busy, send }
}

export function ReplenishmentForm({ number, limit, initial, onSaved }: Props) {
  const [quantity, change] = useState(initial === undefined ? '' : String(initial))
  const { retry, message, busy, send } = useRequest(number, onSaved)
  const value = Number(quantity)
  const valid = Number.isInteger(value) && value >= 1 && value <= Math.min(999, limit)
  return <form className="batch-details" onSubmit={event => {
    event.preventDefault()
    if (retry || valid) void send(value).then(() => change(''))
  }}>
    <label>Units to request from bakery
      <input type="number" min="1" max={retry?.quantity ?? Math.min(999, limit)}
        value={retry?.quantity ?? quantity} disabled={busy || !!retry || limit === 0}
        onChange={event => change(event.target.value)}/>
    </label>
    <button className="secondary" disabled={busy || (!valid && !retry)}>
      {busy ? 'Saving…' : retry ? 'Retry replenishment request' : 'Send replenishment request'}
    </button>
    {message && <p role={message.error ? 'alert' : 'status'}>{message.text}</p>}
  </form>
}
