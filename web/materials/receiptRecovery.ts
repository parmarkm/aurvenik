import { materialReceiptSchema, type MaterialReceiptInput } from '../../shared/materials'
import { ApiError, receiveMaterial } from '../api'
import { staffStorageKey } from '../staff-storage'

const key = 'aurvenik.material.receipt.v1'

export function pendingReceipt() {
  try {
    const stored = sessionStorage.getItem(staffStorageKey(key))
    if (stored) return materialReceiptSchema.safeParse(JSON.parse(stored)).data
  } catch { return undefined }
}

export async function commitReceipt(input: MaterialReceiptInput) {
  const storage = staffStorageKey(key)
  sessionStorage.setItem(storage, JSON.stringify(input))
  try {
    const result = await receiveMaterial(input)
    sessionStorage.removeItem(storage)
    return result
  } catch (cause) {
    if (cause instanceof ApiError && [400, 409].includes(cause.status)) sessionStorage.removeItem(storage)
    throw cause
  }
}
