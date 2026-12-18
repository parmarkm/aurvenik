import { newMaterialSchema, type NewMaterial } from '../../shared/materialCatalog'
import { materialProfileSchema, type MaterialProfileInput } from '../../shared/materialProfile'
import { ApiError, saveMaterial, updateMaterial } from '../api'
import { staffStorageKey } from '../staff-storage'

type Command = NewMaterial | MaterialProfileInput
const key = 'aurvenik.material.catalog.v1'

export function pendingMaterial(): Command | undefined {
  try {
    const stored = sessionStorage.getItem(staffStorageKey(key))
    if (!stored) return
    const value: unknown = JSON.parse(stored)
    return newMaterialSchema.safeParse(value).data ?? materialProfileSchema.safeParse(value).data
  } catch { return undefined }
}

export async function commitMaterial(input: Command) {
  const storage = staffStorageKey(key)
  const pending = pendingMaterial()
  if (pending && pending.operationId !== input.operationId) {
    throw new ApiError('Retry the unconfirmed material save first.', 409)
  }
  sessionStorage.setItem(storage, JSON.stringify(input))
  try {
    const result = 'version' in input ? await updateMaterial(input) : await saveMaterial(input)
    sessionStorage.removeItem(storage)
    return result
  } catch (cause) {
    if (cause instanceof ApiError && [400, 403, 409].includes(cause.status)) sessionStorage.removeItem(storage)
    throw cause
  }
}
