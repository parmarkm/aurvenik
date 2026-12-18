import { write } from './activity/context'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { BatchError, availableBakery } from '../../shared/batches'
import { includeShortages, shortageTotals } from './shortageRows'
import { outstanding, type ReplenishmentInput } from '../../shared/replenishment'
import { plans } from './batches'

async function request(
  db: PgliteDatabase, number: number, input: ReplenishmentInput, now: Date, calendar: Intl.DateTimeFormat,
) {
  return write(db, async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    const snapshot = row?.snapshot
    if (!snapshot?.output) throw new BatchError('Choose a completed batch.', 409)
    const requests = snapshot.replenishments ?? []
    const prior = requests.find(item => item.operationId === input.operationId)
    if (prior) {
      if (prior.quantity !== input.quantity) throw new BatchError('This request ID was already used.', 409)
      return prior
    }
    if (snapshot.output.expiry < calendar.format(now)) throw new BatchError('The batch has expired.', 409)
    const pending = requests.reduce((total, item) => total + outstanding(item), 0)
    const stock = includeShortages(snapshot, (await shortageTotals(tx, number)).get(number))
    if (input.quantity > availableBakery(stock) - pending) {
      throw new BatchError('The bakery has fewer unrequested units. Refresh the batch.', 409)
    }
    const entry = { ...input, requestedAt: now.toISOString(), sent: 0 }
    await tx.update(plans).set({ snapshot: { ...snapshot, replenishments: [...requests, entry] } })
      .where(eq(plans.number, number))
    return entry
  })
}

async function cancel(db: PgliteDatabase, number: number, id: string) {
  return write(db, async tx => {
    const [row] = await tx.select().from(plans).where(eq(plans.number, number))
    const requests = row?.snapshot.replenishments ?? []
    const entry = requests.find(item => item.operationId === id)
    if (!entry) throw new BatchError('Replenishment request not found.', 400)
    if (!outstanding(entry)) return entry
    const cancelled = { ...entry, cancelled: true as const }
    const snapshot = { ...row.snapshot, replenishments: requests.map(item => item === entry ? cancelled : item) }
    await tx.update(plans).set({ snapshot }).where(eq(plans.number, number))
    return cancelled
  })
}

export function replenishmentStore(db: PgliteDatabase, calendar: Intl.DateTimeFormat, clock: () => Date) {
  return {
    request: (number: number, input: ReplenishmentInput) => request(db, number, input, clock(), calendar),
    cancel: (number: number, id: string) => cancel(db, number, id),
  }
}
