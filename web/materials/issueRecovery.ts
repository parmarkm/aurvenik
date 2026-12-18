import { materialIssueSchema, type MaterialIssue } from '../../shared/materialIssue'
import { ApiError, saveMaterialIssue } from '../api'
import { staffStorageKey } from '../staff-storage'

const key = 'aurvenik.material.issue.v1'

export function pendingIssue() {
  try {
    const saved = sessionStorage.getItem(staffStorageKey(key))
    if (saved) return materialIssueSchema.safeParse(JSON.parse(saved)).data
  } catch { return undefined }
}

export async function commitIssue(input: MaterialIssue) {
  const storage = staffStorageKey(key)
  const prior = pendingIssue()
  if (prior && prior.operationId !== input.operationId) throw new ApiError('Retry the previous issue first.', 409)
  sessionStorage.setItem(storage, JSON.stringify(input))
  try {
    const result = await saveMaterialIssue(input)
    sessionStorage.removeItem(storage)
    return result
  } catch (cause) {
    if (cause instanceof ApiError && [400, 403, 409].includes(cause.status)) sessionStorage.removeItem(storage)
    throw cause
  }
}
