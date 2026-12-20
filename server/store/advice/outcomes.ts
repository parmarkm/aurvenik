import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { batchSnapshots } from '../batchRows'
import { shiftDay } from '../tradingDay'

type Outcome = { planned: number; produced: number; waste: number }
type DailyOutcome = Outcome & { productId: string; day: string }

// Keep planning, completion and disposal separate. Joining a plan to its waste
// reports directly would repeat its planned and finished units for every report.
function outcomeQuery(today: string) {
  return sql`
    SELECT snapshot->>'productId' AS "productId", event.day,
      sum(event.planned)::int AS planned, sum(event.produced)::int AS produced, sum(event.waste)::int AS waste
    FROM ${batchSnapshots} AS batches
    CROSS JOIN LATERAL (
      SELECT snapshot->>'manufactured', (snapshot->>'quantity')::int, 0, 0
      UNION ALL
      SELECT snapshot#>>'{output,manufactured}', 0, (snapshot#>>'{output,quantity}')::int, 0
      UNION ALL
      SELECT to_char((w->>'reportedAt')::timestamptz AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'),
        0, 0, (w->>'quantity')::int
      FROM jsonb_array_elements(snapshot->'waste') w
      WHERE w->>'status' = 'approved'
    ) AS event(day, planned, produced, waste)
    WHERE snapshot->'purchase' IS NULL
      AND event.day >= ${shiftDay(today, -28)} AND event.day < ${today}
    GROUP BY "productId", event.day
    ORDER BY "productId", event.day
  `
}

// Re-read current decisions so later approvals appear on the original day of loss.
export async function readOutcomes(tx: PgliteDatabase, today: string) {
  const { rows } = await tx.execute<DailyOutcome>(outcomeQuery(today))
  const result = new Map<string, Map<string, Outcome>>()
  for (const { productId, day, planned, produced, waste } of rows) {
    const days = result.get(productId) ?? new Map<string, Outcome>()
    days.set(day, { planned, produced, waste })
    result.set(productId, days)
  }
  return result
}
