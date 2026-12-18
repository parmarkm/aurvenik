import { billInputSchema } from '../../../shared/materialBills'
import { ApiError, saveMaterialBill } from '../../api'
import { staffStorageKey } from '../../staff-storage'

function remember(key: string, input: unknown) {
  const storage = staffStorageKey(key)
  const entry = JSON.stringify(input)
  sessionStorage.setItem(storage, entry)
  return () => {
    if (sessionStorage.getItem(storage) === entry) sessionStorage.removeItem(storage)
  }
}

// Keep the confirmed command in this operator's tab until its outcome is known.
export function recoverable<Input, Result>(key: string, parse: (raw: unknown) => Input | undefined,
  save: (input: Input) => Promise<Result>) {
  function pending() {
    try {
      const entry = sessionStorage.getItem(staffStorageKey(key))
      if (entry) return parse(JSON.parse(entry))
    } catch { return undefined }
  }
  async function post(input: Input) {
    const clear = remember(key, input)
    try {
      const result = await save(input)
      clear()
      return result
    } catch (error) {
      if (error instanceof ApiError && [400, 403, 409, 413].includes(error.status)) clear()
      throw error
    }
  }
  return { pending, post }
}

export const { pending: pendingPurchaseBill, post: postPurchaseBill } = recoverable(
  'aurvenik.material.bill.v1', raw => billInputSchema.safeParse(raw).data, saveMaterialBill,
)
