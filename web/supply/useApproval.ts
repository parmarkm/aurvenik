import { useRef, useState } from 'react'
import { reviewMatch, supplySchema, type SupplyChange, type SupplyInput } from '../../shared/supply'
import { newId } from '../operation'
import { ApiError } from '../request'
import { saveSupply, type Evidence } from './api'
import type { View } from './model'

type Proposal = { input: SupplyInput; differences?: string[] }
type Failure = { message: string; retry?: boolean; reload?: boolean }

function proposal(view: View, change: SupplyChange, evidence?: Evidence): Proposal {
  const { siteId, entries, book } = view
  const parsed = supplySchema.safeParse({ operationId: newId(), revision: entries.length, siteId, change, evidence })
  if (!parsed.success) {
    const first = parsed.error.issues[0]
    throw new Error([first.path.join(' '), first.message].filter(Boolean).join(' · '))
  }
  const differences = change.action === 'invoice' ? reviewMatch(book, siteId, change).differences : undefined
  if (parsed.data.change.action === 'invoice') parsed.data.change.reviewed = differences
  return { input: parsed.data, differences }
}

function failure(error: unknown): Failure {
  if (error instanceof ApiError && error.status < 500) return { message: error.message, reload: error.status === 409 }
  return { message: 'Save unconfirmed. Retry the same request to check the result.', retry: true }
}

function useSave(saved: () => void, reset: () => void) {
  const lock = useRef(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState<Failure>()
  async function save(input: SupplyInput) {
    if (lock.current || error?.reload) return
    lock.current = true
    wait(true)
    try {
      await saveSupply(input)
      saved()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) reset()
      else warn(failure(cause))
    } finally {
      wait(false)
      lock.current = false
    }
  }
  return { busy, error, warn, save }
}

export function useApproval(view: View, saved: () => void, reset: () => void) {
  const [draft, update] = useState<Proposal>()
  const [evidence, attach] = useState<Evidence>()
  const [waiting, pending] = useState(false)
  const { busy, error, warn, save } = useSave(saved, reset)
  const locked = busy || !!error?.retry
  function review(change: SupplyChange) {
    if (waiting || draft || locked) return
    try {
      update(proposal(view, change, evidence))
      warn(undefined)
    } catch (cause) {
      warn({ message: cause instanceof Error ? cause.message : 'Review the details before continuing.' })
    }
  }
  function edit() {
    if (locked) return
    warn(undefined)
    update(undefined)
  }
  return { draft, busy, error, locked, review, edit, save, waiting, file: { pending, attach } }
}
