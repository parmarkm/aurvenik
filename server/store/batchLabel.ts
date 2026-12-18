import { BatchError } from '../../shared/batches'
import { labelRequestSchema, type BatchLabelJob, type LabelRequest } from '../../shared/batchLabel'
import { planCode } from '../../shared/planCode'
import type { ProductionChange } from './production'

export function labelJob(number: number, createdAt: string): BatchLabelJob {
  return { id: planCode(number), createdAt, attempts: [] }
}

export function requestLabel(input: LabelRequest, actor: string, clock: () => Date): ProductionChange {
  return async (_, batch) => {
    if (!labelRequestSchema.safeParse(input).success) throw new BatchError('Check the label request.', 400)
    if (!batch.output || input.planId !== batch.operationId) {
      throw new BatchError('Review a completed bakery batch before printing a label.', 409)
    }
    const requestedAt = clock().toISOString()
    const job = batch.labelJob ?? labelJob(batch.number, batch.output.completedAt ?? requestedAt)
    const prior = job.attempts.find(item => item.operationId === input.operationId)
    if (prior) {
      if (prior.requestedBy !== actor || prior.revision !== input.revision) {
        throw new BatchError('This label request ID has already been used.', 409)
      }
      return
    }
    if (job.attempts.length !== input.revision) throw new BatchError('Label changed. Refresh Batches before reprinting.', 409)
    const attempt = { ...input, requestedBy: actor, requestedAt, status: 'unconfirmed' as const }
    return { labelJob: { ...job, attempts: [...job.attempts, attempt] } }
  }
}
