import { measuredInventorySchema, type InventoryInput } from '../../shared/inventory'
import { ApiError, saveInventory } from '../api'
import { staffStorageKey } from '../staff-storage'

const key = 'aurvenik.inventory.change.v1'

export function pendingInventory() {
  try {
    const stored = sessionStorage.getItem(staffStorageKey(key))
    if (stored) return measuredInventorySchema.safeParse(JSON.parse(stored)).data
  } catch { return undefined }
}

export async function commitInventory(input: InventoryInput) {
  const storage = staffStorageKey(key)
  sessionStorage.setItem(storage, JSON.stringify(input))
  try {
    const result = await saveInventory(input)
    sessionStorage.removeItem(storage)
    return result
  } catch (cause) {
    if (cause instanceof ApiError && [400, 403, 409].includes(cause.status)) sessionStorage.removeItem(storage)
    throw cause
  }
}
