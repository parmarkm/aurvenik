import { useState, type FormEvent } from 'react'
import type { StaffSession } from '../../shared/staff'
import { ApiError } from '../request'
import type { SessionActions } from './useStaffSession'

type Authenticate = (fields: FormData) => Promise<StaffSession>

export function useCredentials(actions: SessionActions, authenticate: Authenticate) {
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    wait(true)
    warn('')
    try {
      actions.enter(await authenticate(new FormData(event.currentTarget)))
    } catch (cause) {
      if (cause instanceof ApiError && cause.status < 500) {
        if (cause.status === 409) await actions.refresh()
        warn(cause.message)
      } else {
        // The server may already have changed the session before the reply was lost.
        warn('Could not confirm access. Check your connection and try again.')
        await actions.refresh()
      }
    } finally { wait(false) }
  }
  return { busy, error, submit }
}
