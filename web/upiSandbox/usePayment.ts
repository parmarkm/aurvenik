import { useEffect, useRef, useState } from 'react'
import type { Checkout, Sale } from '../../shared/contracts'
import { sandboxUpiStart, type SandboxUpiStart, type SandboxUpiView } from '../../shared/upiSandbox'
import { ApiError } from '../request'
import { newId } from '../operation'
import { staffStorageKey } from '../staff-storage'
import { begin, cancel, finish, status } from './api'

function restore(key: string) {
  const raw = sessionStorage.getItem(key)
  if (!raw) return
  try { return sandboxUpiStart.parse(JSON.parse(raw)) } catch { sessionStorage.removeItem(key) }
}

function useRequest() {
  const [busy, block] = useState(false)
  const [error, explain] = useState('')
  const running = useRef(false)
  async function run(work: () => Promise<void>) {
    if (running.current) return
    running.current = true
    block(true)
    explain('')
    try { await work() } catch (cause) {
      explain(cause instanceof Error ? cause.message : 'Unable to read sandbox UPI. Try the same reference again.')
    } finally { block(false); running.current = false }
  }
  return { busy, error, run }
}

function useAttempt() {
  const key = staffStorageKey('aurvenik.pending.sandbox-upi.v1')
  const [command, save] = useState(() => restore(key))
  const [shown, show] = useState(!!command)
  const [view, render] = useState<SandboxUpiView>()
  const request = useRequest()
  function open(input: SandboxUpiStart) {
    sessionStorage.setItem(key, JSON.stringify(input))
    save(input)
    show(true)
    return request.run(async () => {
      try { render(await begin(input)) } catch (error) {
        if (error instanceof ApiError && [400, 403, 409, 412, 422].includes(error.status)) {
          sessionStorage.removeItem(key)
          save(undefined)
        }
        throw error
      }
    })
  }
  useEffect(() => { if (command) void open(command) }, [])
  function clear() {
    sessionStorage.removeItem(key)
    save(undefined)
    render(undefined)
    show(false)
  }
  return { command, shown, show, view, render, open, clear, ...request }
}

export function useSandboxPayment(done: (sale: Sale) => void) {
  const attempt = useAttempt()
  const { command, open, clear, render, run, show, view } = attempt
  function start(order: Checkout) {
    const input = command ?? sandboxUpiStart.parse({ id: newId(), order })
    return open(input)
  }
  function leave() {
    if (view?.status === 'confirmed' || view?.status === 'pending' || !view) show(false)
    else clear()
  }
  return {
    ...attempt, start, leave,
    refresh: () => command && run(async () => render(await status(command.id))),
    cancelAttempt: () => command && run(async () => render(await cancel(command.id))),
    retryStart: () => command && open(command),
    settle: () => command && run(async () => { const receipt = await finish(command.id); clear(); done(receipt) }),
  }
}

export type SandboxPayment = ReturnType<typeof useSandboxPayment>
