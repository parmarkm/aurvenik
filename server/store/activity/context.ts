import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'

const actor = new AsyncLocalStorage<string>()
type Transaction = Parameters<Parameters<PgliteDatabase['transaction']>[0]>[0]
const clocks = new WeakMap<PgliteDatabase, () => Date>()

export function bindActivityClock(db: PgliteDatabase, clock: () => Date) {
  clocks.set(db, clock)
}

export function asOperator(username: string, next: () => void) {
  actor.run(username, next)
}

// Capture the authenticated identity before entering the single-connection queue.
// PostgreSQL discards this context on COMMIT or ROLLBACK, including after a failed write.
export function write<T>(db: PgliteDatabase, work: (tx: Transaction) => Promise<T>) {
  const username = actor.getStore()
  return db.transaction(async tx => {
    const clock = clocks.get(db)
    if (clock) {
      const metadata = JSON.stringify({ username, at: clock().toISOString(), transactionId: randomUUID() })
      await tx.execute(sql`SELECT set_config('aurvenik.activity', ${metadata}, true)`)
    }
    return work(tx)
  })
}
