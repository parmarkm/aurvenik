import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { OtpChange, OtpView } from '../../../shared/otpSettings'
import { newId } from '../../operation'
import { ApiError, request } from '../../request'
import { dirty, initialFields, prepare, type Fields } from './form'
import type { OtpIntent } from './useOtpSection'

const endpoint = '/api/settings/otp'

export type Props = {
  intent: OtpIntent
  mark: (dirty: boolean) => void
  block: (saving: boolean) => void
}

export function useGatewayView() {
  const [view, load] = useState<OtpView>()
  const [attempt, retry] = useState(0)
  const [failed, fail] = useState(false)
  useEffect(() => {
    let active = true
    request<OtpView>(endpoint).then(result => {
      if (active) load(result)
    }).catch(() => {
      if (active) fail(true)
    })
    return () => { active = false }
  }, [attempt])
  function reload() {
    load(undefined)
    fail(false)
    retry(n => n + 1)
  }
  return { view, failed, reload, refreshed: attempt > 0 }
}

type Failure = { message: string; pending?: OtpChange; stale?: boolean }

function failure(error: unknown, command: OtpChange): Failure {
  if (error instanceof ApiError && error.status < 500) {
    return { message: error.message, stale: error.status === 409 }
  }
  return { message: 'Save could not be confirmed. Retry the same change or reload the saved settings.', pending: command }
}

function useWrite(block: Props['block'], saved: (view: OtpView) => void) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [error, report] = useState<Failure>()
  async function save(command: OtpChange) {
    if (lock.current) return
    lock.current = true
    block(true)
    wait(true)
    report(undefined)
    try {
      saved(await request<OtpView>(endpoint, command, 'PUT'))
    } catch (e) {
      report(failure(e, command))
    } finally {
      wait(false)
      block(false)
      lock.current = false
    }
  }
  return { busy, error, report, save }
}

export function useGateway(initial: OtpView, { intent, mark, block }: Props) {
  const [view, load] = useState(initial)
  const [draft, setDraft] = useState(() => initialFields(initial, intent.action))
  const changed = dirty(view, draft)
  useLayoutEffect(() => { mark(changed) }, [mark, changed])
  const { busy, error, report, save } = useWrite(block, next => {
    load(next)
    setDraft(initialFields(next))
  })
  function edit(fields: Fields) {
    report(undefined)
    setDraft(fields)
  }
  function submit() {
    if (busy || !changed || error?.stale) return
    if (error?.pending) return save(error.pending)
    const command = prepare(view, draft, newId())
    if (!command.success) return report({ message: command.error.issues[0].message })
    return save(command.data)
  }
  const discard = () => edit(initialFields(view))
  return { view, draft, changed, edit, busy, error, submit, discard, saved: initial !== view }
}

export type Gateway = ReturnType<typeof useGateway>
