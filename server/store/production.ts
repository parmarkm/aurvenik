import {
  batchOutputSchema, BatchError, expiryDate, type BatchOutputInput, type BatchPlan,
} from '../../shared/batches'
import { batchQuantityIssue, deductionUnits } from '../../shared/recipeYield'
import { materialNeeds } from '../../shared/inventory'
import { productionScheduleSchema, type ProductionScheduleInput } from '../../shared/productionSchedule'
import { consume } from './inventory'
import { labelJob } from './batchLabel'
import { tradingWindow } from './tradingDay'

export type ProductionChange = (
  tx: Parameters<typeof consume>[0], batch: BatchPlan,
) => Promise<Pick<BatchPlan, 'production' | 'output' | 'materialUse' | 'labelJob'> | undefined>

type Context = { actor: string; clock: () => Date }
type Use = { quantity: number; actor: string; at: string }

type Review = Pick<BatchOutputInput, 'shortageReason' | 'inventoryRevision'>

function sameReview(a: Review, b: Review) {
  return a.shortageReason === b.shortageReason && a.inventoryRevision === b.inventoryRevision
}

async function deduct(tx: Parameters<typeof consume>[0], batch: BatchPlan, use: Use, review: Review) {
  const needs = materialNeeds(batch, use.quantity)
  if (!needs.length) return {}
  await consume(tx, batch.number, needs, review.shortageReason, use.actor, use.at, review.inventoryRevision)
  return { materialUse: use }
}

function assertActor(batch: BatchPlan, actor: string) {
  if (batch.materialUse && batch.materialUse.actor !== actor) {
    throw new BatchError('Another staff member has already recorded material use.', 409)
  }
}

function verifyStart(batch: BatchPlan, input: ProductionScheduleInput, actor: string) {
  if (input.revision !== 0) {
    if (input.startQuantity !== undefined || input.shortageReason !== undefined) {
      throw new BatchError('Only the production stage and ready time can change after production starts.', 409)
    }
    return
  }
  const prior = batch.production
  const quantity = input.startQuantity ?? batch.quantity
  if (quantity > batch.quantity) throw new BatchError('Start no more than the planned quantity.', 400)
  if (!prior) {
    const issue = batch.recipeRuns && batchQuantityIssue(quantity, batch.yieldUnits)
    if (issue) throw new BatchError(issue, 400)
    return
  }
  assertActor(batch, actor)
  if (quantity !== (prior.startQuantity ?? batch.quantity) || !sameReview(prior, input)) {
    throw new BatchError('Production has already started. Review the batch.', 409)
  }
}

function scheduleChange(batch: BatchPlan, input: ProductionScheduleInput, now: Date) {
  const prior = batch.production
  const expectedReadyAt = new Date(input.expectedReadyAt).toISOString()
  const stage = input.stage ?? prior?.stage
  if (prior?.expectedReadyAt === expectedReadyAt && prior.stage === stage) return
  if (batch.output) throw new BatchError('Output has already been recorded.', 409)
  if ((prior?.revision ?? 0) !== input.revision) throw new BatchError('Production changed. Reopen the batch and review it.', 409)
  if (prior?.expectedReadyAt !== expectedReadyAt && Date.parse(expectedReadyAt) <= now.getTime()) {
    throw new BatchError('Choose an expected ready time in the future.', 400)
  }
  const updatedAt = now.toISOString()
  return { ...(prior ?? input), ...(stage && { stage }), expectedReadyAt, revision: input.revision + 1, startedAt: prior?.startedAt ?? updatedAt, updatedAt }
}

export function schedule(request: ProductionScheduleInput, { actor, clock }: Context): ProductionChange {
  return async (tx, batch) => {
    const parsed = productionScheduleSchema.safeParse(request)
    if (!parsed.success) throw new BatchError('Check the ready time, start quantity and shortage reason.', 400)
    const input = parsed.data
    verifyStart(batch, input, actor)
    const production = scheduleChange(batch, input, clock())
    if (!production) return
    // Rescheduling an older, untracked batch must never create backdated usage.
    if (batch.production) return { production }
    const use = { quantity: input.startQuantity ?? batch.quantity, actor, at: production.startedAt }
    return { production, ...await deduct(tx, batch, use, input) }
  }
}

function verifyOutput(batch: BatchPlan, input: BatchOutputInput, actor: string) {
  if (batch.production && input.shortageReason) throw new BatchError('Materials belong to the original production start.', 409)
  const { output } = batch
  const { review } = input
  if (review && review.revision !== (batch.production?.revision ?? 0)) {
    throw new BatchError('Production changed. Reopen the batch before recording output.', 409)
  }
  if (!output) return
  if (!batch.production) assertActor(batch, actor)
  const manufactured = review?.manufactured ?? output.manufactured
  const expiry = review?.expiry ?? expiryDate(manufactured, batch.days)
  if (output.quantity !== input.quantity || !sameReview(output, input) || output.manufactured !== manufactured ||
    output.expiry !== expiry || (output.completedBy && output.completedBy !== actor)) {
    throw new BatchError('Output has already been recorded.', 409)
  }
}

export function complete(request: BatchOutputInput, { actor, clock }: Context): ProductionChange {
  return async (tx, batch) => {
    const parsed = batchOutputSchema.safeParse(request)
    if (!parsed.success) throw new BatchError('Check the actual quantity, expiry and shortage reason.', 400)
    const { quantity, review, shortageReason, inventoryRevision } = parsed.data
    verifyOutput(batch, parsed.data, actor)
    if (batch.output) return
    const now = clock()
    const manufactured = tradingWindow(now, '00:00').day
    if (review && review.manufactured !== manufactured) {
      throw new BatchError('The production date changed. Refresh Batches and review the expiry again.', 409)
    }
    const output = {
      quantity, manufactured, expiry: review?.expiry ?? expiryDate(manufactured, batch.days),
      completedAt: now.toISOString(), completedBy: actor,
      ...(shortageReason && { shortageReason, inventoryRevision }),
    }
    const finished = { output, labelJob: labelJob(batch.number, output.completedAt) }
    if (batch.production) return finished
    // A direct completion confirms the full planned mix, even when some units were lost.
    const use = { quantity: deductionUnits(batch, quantity), actor, at: output.completedAt }
    return { ...finished, ...await deduct(tx, batch, use, parsed.data) }
  }
}
