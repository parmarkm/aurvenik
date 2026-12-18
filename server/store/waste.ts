import { write } from './activity/context'
import { eq, sql } from 'drizzle-orm'
import { pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { availableBakery, availableOutlet, BatchError, locationBalance, type BatchPlan } from '../../shared/batches'
import { includeShortages, shortageTotals } from './shortageRows'
import { expiredDispatchLinks } from './expiredTransfer'
import { wasteInputSchema, wasteLocation, type WasteDecision, type WasteInput, type WasteLocation, type WasteRecord } from '../../shared/waste'
import { plans } from './batches'
import { stockOrders } from './stockRows'

const photos = pgTable('counter_waste_photos', {
  id: text('id').primaryKey(),
  png: text('png').notNull(),
})

export const createWaste = sql`
  CREATE TABLE IF NOT EXISTS counter_waste_photos (
    id text PRIMARY KEY,
    png text NOT NULL
  )
`

type DatabaseReader = Pick<PgliteDatabase, 'select'>
async function usedAtOutlet(tx: DatabaseReader, number: number, soldOnly = false) {
  const orders = await tx.select().from(stockOrders)
  return orders.flatMap(order => order.state === 'cancelled' || (soldOnly && order.state !== 'sold') ? [] : order.allocation)
    .reduce((total, line) => total + (line.batch === number ? line.quantity : 0), 0)
}

async function available(tx: DatabaseReader, number: number, snapshot: Omit<BatchPlan, 'number' | 'operationId'>, location: WasteLocation) {
  const stock = includeShortages(snapshot, (await shortageTotals(tx, number)).get(number))
  return location === 'bakery' ? availableBakery(stock) : availableOutlet(stock, await usedAtOutlet(tx, number))
}

type Report = { number: number; location: WasteLocation; input: WasteInput; actor: string }

function matches(prior: WasteRecord, photo: string | undefined, { location, input, actor }: Report) {
  return prior.location === location && prior.quantity === input.quantity && prior.reason === input.reason &&
    prior.dispatchId === input.dispatchId && prior.pieces?.join() === input.pieces?.join() &&
    prior.expiredTransfer === input.expiredTransfer && photo === input.photo && prior.reportedBy === actor
}

async function newEntry(tx: DatabaseReader, snapshot: typeof plans.$inferSelect['snapshot'], report: Report, now: Date) {
  const { number, input, location, actor } = report
  const { photo: png, ...details } = input
  const entry: WasteRecord = { ...details, location, status: 'pending', reportedAt: now.toISOString(), reportedBy: actor }
  if (input.expiredTransfer) {
    entry.dispatchLinks = expiredDispatchLinks(snapshot, input.quantity, now, input)
  } else if (input.quantity > await available(tx, number, snapshot, location)) {
    throw new BatchError('Only unreserved stock still at this location can be reported as waste.', 409)
  }
  return { entry, png }
}

async function report(db: PgliteDatabase, command: Report, clock: () => Date) {
  const { number, location, actor } = command
  const parsed = wasteInputSchema.safeParse(command.input)
  if (!parsed.success || !wasteLocation.safeParse(location).success || !actor.trim()) {
    throw new BatchError('Check the waste report and operator.', 400)
  }
  const input = parsed.data
  return write(db, async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    if (!row?.snapshot.output) throw new BatchError('Choose a completed batch.', 409)
    const snapshot = row.snapshot
    const records = snapshot.waste ?? []
    const prior = records.find(record => record.operationId === input.operationId)
    const [photo] = await tx.select().from(photos).where(eq(photos.id, input.operationId))
    if (prior || photo) {
      if (prior && matches(prior, photo?.png, { ...command, input })) return prior
      throw new BatchError('This waste report ID was already used.', 409)
    }
    const { entry, png } = await newEntry(tx, snapshot, { ...command, input }, clock())
    await tx.insert(photos).values({ id: input.operationId, png })
    await tx.update(plans).set({ snapshot: { ...snapshot, waste: [...records, entry] } }).where(eq(plans.number, number))
    return entry
  })
}

async function checkDisposal(tx: DatabaseReader, row: typeof plans.$inferSelect, location: WasteLocation) {
  const totals = (await shortageTotals(tx, row.number)).get(row.number)
  if (!totals?.[location].pending) return
  const sold = location === 'outlet' ? await usedAtOutlet(tx, row.number, true) : 0
  if (locationBalance(includeShortages(row.snapshot, totals), location, sold) < 0) {
    throw new BatchError('This waste overlaps a stock shortage. Check the damaged units in Night close before disposal.', 409)
  }
}

async function decide(db: PgliteDatabase, number: number, id: string, decision: WasteDecision, actor: string, now: Date) {
  return write(db, async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    const records = row?.snapshot.waste ?? []
    const prior = records.find(record => record.operationId === id)
    if (!prior) throw new BatchError('Waste report not found.', 400)
    if (prior.status === decision) return prior
    if (prior.status !== 'pending') throw new BatchError('This waste report has already been reviewed.', 409)
    if (decision === 'approved') await checkDisposal(tx, row, prior.location)
    const entry = { ...prior, status: decision, decidedBy: actor, decidedAt: now.toISOString() }
    await tx.update(plans).set({ snapshot: {
      ...row.snapshot, waste: records.map(record => record.operationId === id ? entry : record),
    } }).where(eq(plans.number, number))
    return entry
  })
}

export function wasteStore(db: PgliteDatabase, clock: () => Date) {
  return {
    report: (number: number, location: WasteLocation, input: WasteInput, actor: string) =>
      report(db, { number, location, input, actor }, clock),
    decide: (number: number, id: string, decision: WasteDecision, actor: string) =>
      decide(db, number, id, decision, actor, clock()),
    photo: async (id: string) => (await db.select().from(photos).where(eq(photos.id, id)))[0]?.png,
  }
}
