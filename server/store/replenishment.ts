import { write } from './activity/context'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { BatchError, availableBakery } from '../../shared/batches'
import { includeShortages, shortageTotals } from './shortageRows'
import { outstanding, type ReplenishmentInput } from '../../shared/replenishment'
import { batchByNumber, changeBatch } from './batchRows'

async function request(
  db: PgliteDatabase, number: number, input: ReplenishmentInput, now: Date, calendar: Intl.DateTimeFormat,
) {
  return write(db, async tx => {
    const row = await batchByNumber(tx, number)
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
    await changeBatch(tx, number, { ...snapshot, replenishments: [...requests, entry] })
    return entry
  })
}

async function cancel(db: PgliteDatabase, number: number, id: string) {
  return write(db, async tx => {
    const row = await batchByNumber(tx, number)
    const requests = row?.snapshot.replenishments ?? []
    const entry = requests.find(item => item.operationId === id)
    if (!row || !entry) throw new BatchError('Replenishment request not found.', 400)
    if (!outstanding(entry)) return entry
    const cancelled = { ...entry, cancelled: true as const }
    const snapshot = { ...row.snapshot, replenishments: requests.map(item => item === entry ? cancelled : item) }
    await changeBatch(tx, number, snapshot)
    return cancelled
  })
}

export function replenishmentStore(db: PgliteDatabase, calendar: Intl.DateTimeFormat, clock: () => Date) {
  return {
    request: (number: number, input: ReplenishmentInput) => request(db, number, input, clock(), calendar),
    cancel: (number: number, id: string) => cancel(db, number, id),
  }
}
