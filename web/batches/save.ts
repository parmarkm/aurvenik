import { staffStorageKey } from '../staff-storage'
import { useRef, useState } from 'react'
import { batchInputSchema, type BatchInput, type BatchPlan } from '../../shared/batches'
import { ApiError, saveBatch } from '../api'

const key = 'aurvenik.batch.pending.v1'

function pendingInput() {
  const stored = sessionStorage.getItem(staffStorageKey(key))
  if (stored) return batchInputSchema.parse(JSON.parse(stored))
}

// Store the reviewed command before the request. If the response is lost,
// retries must reuse the original product, date, versions and operation ID.
async function commit(input: BatchInput) {
  const storage = staffStorageKey(key)
  sessionStorage.setItem(storage, JSON.stringify(input))
  try {
    const plan = await saveBatch(input)
    sessionStorage.removeItem(storage)
    return plan
  } catch (err) {
    if (err instanceof ApiError && [400, 409].includes(err.status)) sessionStorage.removeItem(storage)
    throw err
  }
}

export function useSave(done: (plan?: BatchPlan) => void) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [pending, remember] = useState(pendingInput)
  const [error, warn] = useState('')
  async function send(input: BatchInput) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    try {
      done(await commit(input))
    } catch (err) {
      warn(err instanceof ApiError ? err.message : 'Could not confirm this plan. Check the connection and retry.')
      done()
    } finally {
      remember(pendingInput())
      lock.current = false
      wait(false)
    }
  }
  return { busy, pending, error, warn, send }
}
