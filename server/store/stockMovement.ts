import { write } from './activity/context'
import { movementKey, movements, previousMovement, type Transfer } from './movementLog'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { availableBakery, BatchError, outletReceiptSchema, type BatchPlan, type OutletReceiptInput } from '../../shared/batches'
import { linkDispatch } from '../../shared/replenishment'
import { dispatchBalances, unusedPieces, type DispatchBalance } from '../../shared/transfer'
import { plans } from './batchRows'
import { includeShortages, shortageTotals } from './shortageRows'

type Snapshot = typeof plans.$inferSelect['snapshot']
const conflict = (message: string) => new BatchError(message, 409)
const duplicate = () => conflict('This movement ID was already used.')

function replay(plan: Snapshot, { input, actor, kind }: Transfer) {
  const dispatch = plan.dispatches?.find(row => row.operationId === input.operationId)
  const receipt = plan.receipts?.find(row => row.operationId === input.operationId)
  const prior = kind === 'dispatch' ? dispatch : receipt
  if (!dispatch && !receipt) return false
  const author = dispatch?.dispatchedBy ?? receipt?.receivedBy
  const dispatchId = receipt?.implicitDispatch ? undefined : receipt?.dispatchId
  if (!prior || (author && actor !== author) || prior.quantity !== input.quantity || dispatchId !== input.dispatchId ||
    prior.pieces?.join() !== input.pieces?.join()) throw duplicate()
  return true
}

function checkCount(input: OutletReceiptInput, actual?: number) {
  if (input.expectedRemaining !== undefined && actual !== input.expectedRemaining) {
    throw conflict('Stock changed since review. Refresh transfers and check the count.')
  }
}

function dispatch(plan: Snapshot, { input, actor }: Transfer, dispatchedAt: string) {
  if (input.dispatchId) throw new BatchError('Do not specify a previous dispatch when sending stock.', 400)
  checkCount(input, availableBakery(plan))
  if (input.quantity > availableBakery(plan)) throw conflict('The bakery has fewer units left.')
  if (input.pieces) {
    const unused = new Set(unusedPieces(plan))
    if (input.pieces.some(piece => !unused.has(piece))) throw conflict('Check piece numbers against actual output and earlier dispatches.')
  }
  const { updated, links } = linkDispatch(plan.replenishments ?? [], input.quantity)
  const send = { ...input, dispatchedAt, dispatchedBy: actor, requests: links }
  return { replenishments: updated, dispatches: [...(plan.dispatches ?? []), send] }
}

export function checkArrival(row: DispatchBalance | undefined, { quantity, pieces }: { quantity: number; pieces?: number[] }) {
  if (!row || quantity > row.remaining) throw conflict('Only receive units still in transit on the selected dispatch. Refresh transfers.')
  if (!!pieces !== !!row.send.pieces || pieces?.some(piece => !row.waiting?.includes(piece))) {
    throw conflict('Check piece numbers against units still in transit on that dispatch.')
  }
  return row.send.operationId
}

function receive(plan: Snapshot, { input, actor }: Transfer, receivedAt: string) {
  const open = dispatchBalances(plan).filter(row => row.remaining > 0)
  if (!input.dispatchId && open.length > 1) throw conflict('Choose a single dispatch for this receipt.')
  const row = input.dispatchId ? open.find(row => row.send.operationId === input.dispatchId) : open[0]
  checkCount(input, row?.remaining)
  const dispatchId = checkArrival(row, input)
  const entry = {
    ...input, dispatchId, receivedAt, receivedBy: actor, fromDispatch: true as const,
    ...(!input.dispatchId && { implicitDispatch: true as const }),
  }
  return { receipts: [...(plan.receipts ?? []), entry] }
}

type Context = { clock: () => Date; day: () => string }
export async function moveStock(db: PgliteDatabase, number: number, movement: Transfer, context: Context) {
  const parsed = outletReceiptSchema.safeParse(movement.input)
  if (!parsed.success || !movement.actor.trim()) throw new BatchError('Check the movement, quantity and piece numbers.', 400)
  const command = { ...movement, input: parsed.data }
  const key = movementKey(number, command)
  return write(db, async tx => {
    const prior = await previousMovement(tx, key)
    if (prior?.result) return prior.result
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row?.snapshot.output) throw conflict('Record actual production before receiving stock.')
    if (row.snapshot.purchase) throw conflict('Purchased stock is already at the outlet.')
    const balances = (await shortageTotals(tx, number)).get(number)
    const plan: BatchPlan = includeShortages({ number, operationId: row.operationId, ...row.snapshot }, balances)
    if (prior && replay(plan, command)) return plan
    if (prior) throw duplicate()
    if (row.snapshot.output.expiry < context.day()) throw conflict('This batch has expired.')
    const apply = command.kind === 'dispatch' ? dispatch : receive
    const patch = apply(plan, command, context.clock().toISOString())
    const result = { ...plan, ...patch }
    await tx.insert(movements).values({ ...key, result })
    await tx.update(plans).set({ snapshot: { ...row.snapshot, ...patch } }).where(eq(plans.number, number))
    return result
  })
}
