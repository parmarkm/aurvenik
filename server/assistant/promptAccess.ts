import { allows } from '../../modules/operations/index'
import { reservedInsightPrompt } from '../../shared/insights'
import { DirectoryError } from '../../shared/directory'
import { localOnly, localOperation, permits } from '../../shared/operations'
import { packagingRequest } from '../../shared/packaging'
import { requestedPlan } from '../../shared/planCode'
import { assignedPrompt } from '../../shared/workforce/operations'
import type { StaffRole, StaffScope } from '../../shared/staff'
import { allowsTask, type AssistantAnswer } from '../../shared/tasks'
import type { SalesSummary } from '../../shared/contracts'

// Only recipe yield and packaging use a local parser inside a proposal API.
// Every other registered local prompt belongs in its own editor.
export function checkRoute(path: string, text: string, role?: StaffRole, scope?: StaffScope | null) {
  const local = localOperation(text)
  if (local && (!permits(role, local) || (scope !== undefined && !assignedPrompt(role, scope ?? undefined, local, text)))) {
    throw new DirectoryError('Your account cannot perform this operation.', 403)
  }
  // Older hold clients may still ask for a discard preview. The hold parser resolves it locally.
  if (path === '/hold' && local?.id === 'counter.cancellation' && /^(?:please +)?discard /i.test(text.trim())) return {}
  if (!path && local) return { destination: local.task }
  if (path === '/recipe' && (local?.id === 'yield' || packagingRequest(text))) return { recipe: true }
  if (reservedInsightPrompt(text) || localOnly(text) || local) return { invalid: true }
  return {}
}

export function checkedAnswer(answer: AssistantAnswer, prompt: string, role?: StaffRole) {
  if (!('task' in answer)) return answer
  const newPlan = answer.task === 'batch' && !requestedPlan(prompt)
  if (!allowsTask(role, answer.task) || (newPlan && !allows(role, 'production'))) {
    throw new DirectoryError('Your account does not have access to this workspace.', 403)
  }
  return answer
}

export function salesReader(role: StaffRole | undefined, read: () => Promise<SalesSummary>) {
  return () => {
    if (!allowsTask(role, 'sales')) throw new DirectoryError('Only counter staff can read sales.', 403)
    return read()
  }
}
