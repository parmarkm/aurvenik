import { useRef, useState } from 'react'
import { procurementSchema, type ProcurementInput } from '../../shared/procurement'
import { ApiError, saveProcurement } from '../api'
import { recoverable } from './bills/pending'

const recovery = recoverable('aurvenik.procurement.v1', raw => procurementSchema.safeParse(raw).data, saveProcurement)

function postingError(error: unknown) {
  if (error instanceof ApiError) return error
  return new Error(recovery.pending() ? 'Save unconfirmed. Retry the pending purchase in Inventory management.' :
    'Allow browser storage before saving a purchase.')
}

export function usePurchasing(refresh: () => void) {
  const [pending, update] = useState(recovery.pending)
  const [busy, wait] = useState(false)
  const active = useRef(false)
  async function save(input: ProcurementInput) {
    const retry = recovery.pending()
    if (active.current || (retry && retry.operationId !== input.operationId)) {
      throw new Error('Finish the pending purchase before starting another.')
    }
    active.current = true
    wait(true)
    try {
      const record = await recovery.post(retry ?? input)
      refresh()
      return record
    } catch (error) {
      throw postingError(error)
    } finally {
      update(recovery.pending())
      wait(false)
      active.current = false
    }
  }
  return { pending, busy, save }
}

export type Purchasing = ReturnType<typeof usePurchasing>
