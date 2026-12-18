import { isDeepStrictEqual } from 'node:util'
import { desc, eq, sql } from 'drizzle-orm'
import { boolean, integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MaterialError } from '../../shared/materials'
import { calendarInputSchema, type CalendarInput, type PlanningCalendar } from '../../shared/planning/calendar'
import { write } from './activity/context'

const history = pgTable('material_planning_calendar', {
  operationId: text('operation_id').primaryKey(),
  actor: text().notNull(),
  createdAt: text('created_at').notNull(),
  revision: integer().notNull(),
  changed: boolean().notNull(),
  input: jsonb().$type<CalendarInput>().notNull(),
})

export const createPlanningCalendar = sql`
  CREATE TABLE IF NOT EXISTS material_planning_calendar (
    operation_id text PRIMARY KEY, actor text NOT NULL, created_at text NOT NULL,
    revision integer NOT NULL, changed boolean NOT NULL, input jsonb NOT NULL,
    committed_revision integer GENERATED ALWAYS AS (CASE WHEN changed THEN revision END) STORED UNIQUE
  )
`

export async function readPlanningCalendar(tx: Pick<PgliteDatabase, 'select'>): Promise<PlanningCalendar> {
  const [latest] = await tx.select().from(history)
    .where(eq(history.changed, true)).orderBy(desc(history.revision)).limit(1)
  return latest ? { periods: latest.input.periods, revision: latest.revision } : { periods: [], revision: 0 }
}

function replay(prior: typeof history.$inferSelect, actor: string, input: CalendarInput) {
  if (prior.actor !== actor || !isDeepStrictEqual(prior.input, input)) {
    throw new MaterialError('This request ID belongs to another calendar change or operator.', 409)
  }
  return { periods: prior.input.periods, revision: prior.revision }
}

export function planningCalendarStore(db: PgliteDatabase, clock: () => Date) {
  async function save(command: CalendarInput, actor: string): Promise<PlanningCalendar> {
    const checked = calendarInputSchema.safeParse(command)
    if (!checked.success || !actor.trim()) throw new MaterialError('Check calendar names, dates and operator.', 400)
    const input = checked.data
    const { periods, operationId } = input
    return write(db, async tx => {
      await tx.execute(sql`LOCK TABLE material_planning_calendar IN SHARE ROW EXCLUSIVE MODE`)
      const [prior] = await tx.select().from(history).where(eq(history.operationId, operationId))
      if (prior) return replay(prior, actor, input)
      const current = await readPlanningCalendar(tx)
      if (input.revision !== current.revision) {
        throw new MaterialError('Calendar changed. Close and reopen it to review the latest dates.', 409)
      }
      const changed = !isDeepStrictEqual(current.periods, periods)
      const revision = current.revision + Number(changed)
      await tx.insert(history).values({ operationId, actor, createdAt: clock().toISOString(), changed, revision, input })
      return { periods, revision }
    })
  }
  return { read: () => readPlanningCalendar(db), save }
}
