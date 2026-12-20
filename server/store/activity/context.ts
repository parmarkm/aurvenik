import { asOperator, currentOperator } from '../../operator'
import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'

export { asOperator }
type Transaction = Parameters<Parameters<PgliteDatabase['transaction']>[0]>[0]
type Check = (tx: Transaction) => Promise<void>
const checks = new WeakMap<PgliteDatabase, Check>()

export function bindWriteCheck(db: PgliteDatabase, check: Check) {
  checks.set(db, check)
}

const clocks = new WeakMap<PgliteDatabase, () => Date>()

export function bindActivityClock(db: PgliteDatabase, clock: () => Date) {
  clocks.set(db, clock)
}

// Capture the authenticated identity before entering the single-connection queue.
// PostgreSQL discards this context on COMMIT or ROLLBACK, including after a failed write.
export function write<T>(db: PgliteDatabase, work: (tx: Transaction) => Promise<T>) {
  const username = currentOperator()
  return db.transaction(async tx => {
    await checks.get(db)?.(tx)
    const clock = clocks.get(db)
    if (clock) {
      const metadata = JSON.stringify({ username, at: clock().toISOString(), transactionId: randomUUID() })
      await tx.execute(sql`SELECT set_config('aurvenik.activity', ${metadata}, true)`)
    }
    return work(tx)
  })
}
