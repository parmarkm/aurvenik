import { useLayoutEffect, useRef, useState } from 'react'
import type { Checkout } from '../../shared/contracts'
import type { CounterTotal } from '../../shared/counterTotal'
import type { Held } from '../../shared/holds'
import { ApiError, reviewCounterTotal } from '../api'

type View = { result?: CounterTotal; error?: string }

async function read(order: Checkout, held?: Held): Promise<View> {
  const { operationId, service, items, menuRevision = 0, cartCommand } = order
  const holdRevision = held ? held.revision ?? 0 : undefined
  try {
    const result = await reviewCounterTotal({ operationId, service, items, menuRevision, cartCommand, holdRevision })
    if (result.version !== 1 || !/^[a-f0-9]{64}$/.test(result.reviewRef) || !Array.isArray(result.lines) ||
        result.lines.length !== items.length || !Number.isSafeInteger(result.payable)) throw new Error()
    return { result }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : 'Could not check this total. Try again.' }
  }
}

export function useTotalReview(order: Checkout, held: Held | undefined, enabled: boolean) {
  const [view, set] = useState<View>()
  const sequence = useRef(0)
  useLayoutEffect(() => {
    set(undefined)
    return () => { sequence.current++ }
  }, [order, held, enabled])
  function close() {
    sequence.current++
    set(undefined)
  }
  async function open() {
    if (!enabled) return
    const request = ++sequence.current
    set({})
    const next = await read(order, held)
    if (request === sequence.current) set(next)
  }
  return { enabled, view, open, close }
}
