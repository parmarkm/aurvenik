import { write } from './activity/context'
import { desc, eq, inArray } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { locationBalance } from '../../shared/batches'
import { ClosingError } from '../../shared/closing'
import { shortageDecisionSchema, type ShortageDecision, type ShortageReport } from '../../shared/shortages'
import { plans } from './batches'
import { batchUsage } from './closingStock'
import { includeShortages, report, shortages, shortageTotals } from './shortageRows'

type Read = Pick<PgliteDatabase, 'select'>
type Row = typeof shortages.$inferSelect

// A stock loss must not consume a customer's reservation or a unit set aside as waste.
async function withConflicts(tx: Read, entries: ShortageReport[]) {
  const pending = entries.filter(entry => entry.status === 'pending')
  if (!pending.length) return entries
  const rows = await tx.select().from(plans).where(inArray(plans.number, pending.map(entry => entry.batch)))
  const snapshots = new Map(rows.map(row => [row.number, row.snapshot]))
  const { sold, reserved } = await batchUsage(tx, new Set())
  const totals = await shortageTotals(tx)
  return entries.map(entry => {
    const { batch, location } = entry
    const snapshot = snapshots.get(batch)
    if (!snapshot || entry.status !== 'pending') return entry
    const stock = includeShortages(snapshot, totals.get(batch))
    const committed = (sold.get(batch) ?? 0) + (reserved.get(batch) ?? 0)
    const balance = locationBalance(stock, location, committed)
    return balance < 0 ? { ...entry, conflict: -balance } : entry
  })
}

export async function listShortages(tx: Read) {
  const rows = await tx.select().from(shortages).orderBy(desc(shortages.number))
  return withConflicts(tx, rows.map(report))
}

function replay(row: Row, input: ShortageDecision, actor: string) {
  if (row.number !== input.number || row.status !== input.decision ||
    row.resolution?.decidedBy !== actor || row.resolution.reason !== input.reason ||
    row.resolution.foundQuantity !== input.foundQuantity) {
    throw new ClosingError('This decision ID has already been used. Refresh the shortage list.', 409)
  }
  return report(row)
}

async function checkDecision(tx: Read, input: ShortageDecision) {
  const [row] = await tx.select().from(shortages).where(eq(shortages.number, input.number))
  if (!row) throw new ClosingError('Stock shortage not found.', 404)
  if (row.status !== 'pending') throw new ClosingError('This shortage has already been reviewed. Refresh to see the outcome.', 409)
  if (input.decision === 'found' && (input.foundQuantity ?? 1) > row.quantity) {
    throw new ClosingError('Check how many units are on hold.', 400)
  }
  if (input.decision === 'found' && row.quantity > 1 && input.foundQuantity === undefined) {
    throw new ClosingError('Enter how many units were found.', 400)
  }
  if (input.decision === 'missing') {
    const [current] = await withConflicts(tx, [report(row)])
    if (current.conflict) throw new ClosingError('Check existing reservations and pending waste before confirming this loss.', 409)
  }
  return row
}

async function keepRemainder(tx: Pick<PgliteDatabase, 'insert'>, row: Row, found?: number) {
  if (!found || found === row.quantity) return
  const evidence = { ...row.evidence, fromShortage: row.number }
  await tx.insert(shortages).values({ batch: row.batch, location: row.location, quantity: row.quantity - found, evidence })
}

function decide(db: PgliteDatabase, clock: () => Date, command: ShortageDecision, actor: string) {
  return write(db, async tx => {
    if (!actor || actor === 'local-demo') throw new ClosingError('Sign in as an administrator to review a shortage.', 403)
    const parsed = shortageDecisionSchema.safeParse(command)
    if (!parsed.success) throw new ClosingError('Select a shortage, a decision and a review reason.', 400)
    const input = parsed.data
    const [prior] = await tx.select().from(shortages).where(eq(shortages.decisionId, input.operationId))
    if (prior) return replay(prior, input, actor)
    const row = await checkDecision(tx, input)
    await keepRemainder(tx, row, input.foundQuantity)
    const resolution = {
      reason: input.reason, decidedAt: clock().toISOString(), decidedBy: actor, foundQuantity: input.foundQuantity,
    }
    const [saved] = await tx.update(shortages).set({ status: input.decision, decisionId: input.operationId, resolution })
      .where(eq(shortages.number, input.number)).returning()
    return report(saved)
  })
}

export function shortageStore(db: PgliteDatabase, clock: () => Date) {
  return {
    list: () => db.transaction(listShortages),
    decide: (input: ShortageDecision, actor: string) => decide(db, clock, input, actor),
  }
}
