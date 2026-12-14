import {
  batchOutputSchema, BatchError, expiryDate, type BatchOutputInput, type BatchPlan,
} from '../../shared/batches'
import { materialNeeds } from '../../shared/inventory'
import { productionScheduleSchema, type ProductionScheduleInput } from '../../shared/productionSchedule'
import { consume } from './inventory'

export type ProductionChange = (
  tx: Parameters<typeof consume>[0], batch: BatchPlan,
) => Promise<Pick<BatchPlan, 'production' | 'output' | 'materialUse'> | undefined>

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
      throw new BatchError('Only the ready time can change after production starts.', 409)
    }
    return
  }
  const prior = batch.production
  const quantity = input.startQuantity ?? batch.quantity
  if (quantity > batch.quantity) throw new BatchError('Start no more than the planned quantity.', 400)
  if (!prior) return
  assertActor(batch, actor)
  if (quantity !== (prior.startQuantity ?? batch.quantity) || !sameReview(prior, input)) {
    throw new BatchError('Production has already started. Review the batch.', 409)
  }
}

function scheduleChange(batch: BatchPlan, input: ProductionScheduleInput, now: Date) {
  const prior = batch.production
  const expectedReadyAt = new Date(input.expectedReadyAt).toISOString()
  if (prior?.expectedReadyAt === expectedReadyAt) return
  if (batch.output) throw new BatchError('Output has already been recorded.', 409)
  if ((prior?.revision ?? 0) !== input.revision) throw new BatchError('The ready time changed. Reopen the batch and review it.', 409)
  if (Date.parse(expectedReadyAt) <= now.getTime()) throw new BatchError('Choose an expected ready time in the future.', 400)
  const updatedAt = now.toISOString()
  return { ...(prior ?? input), expectedReadyAt, revision: input.revision + 1, startedAt: prior?.startedAt ?? updatedAt, updatedAt }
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
  if (!batch.output) return
  if (!batch.production) assertActor(batch, actor)
  if (batch.output.quantity !== input.quantity || !sameReview(batch.output, input)) {
    throw new BatchError('Output has already been recorded.', 409)
  }
}

export function complete(request: BatchOutputInput, { actor, clock }: Context, day: () => string): ProductionChange {
  return async (tx, batch) => {
    const parsed = batchOutputSchema.safeParse(request)
    if (!parsed.success) throw new BatchError('Check the actual quantity and shortage reason.', 400)
    const { quantity, shortageReason, inventoryRevision } = parsed.data
    verifyOutput(batch, parsed.data, actor)
    if (batch.output) return
    const manufactured = day()
    const output = {
      quantity, manufactured, expiry: expiryDate(manufactured, batch.days),
      ...(shortageReason && { shortageReason, inventoryRevision }),
    }
    if (batch.production) return { output }
    const use = { quantity, actor, at: clock().toISOString() }
    return { output, ...await deduct(tx, batch, use, parsed.data) }
  }
}
