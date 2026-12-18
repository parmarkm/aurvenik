import { isDeepStrictEqual } from 'node:util'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { MaterialError } from '../../../shared/materials'
import { procurementConflict, procurementSchema, type ProcurementInput } from '../../../shared/procurement'
import { write } from '../activity/context'
import { readMaterialCatalog } from '../materialCatalog'
import { tradingWindow } from '../tradingDay'
import { document, events, lockProcurement, orderBills, readProcurement } from './rows'

export { createProcurement, readProcurement } from './rows'
type Reader = Pick<PgliteDatabase, 'select' | 'execute'>

function validate(command: ProcurementInput, actor: string) {
  if (!actor.trim()) throw new MaterialError('Choose a staff account.', 400)
  const result = procurementSchema.safeParse(command)
  if (!result.success) throw new MaterialError('Check the supplier, dates and document details.', 400)
  // Match the JSON representation on replay, including omitted optional fields.
  return JSON.parse(JSON.stringify(result.data)) as ProcurementInput
}

function replay(row: typeof events.$inferSelect, input: ProcurementInput, actor: string) {
  if (row.actor !== actor || !isDeepStrictEqual(input, row.input)) {
    throw new MaterialError('This purchase request was already used for a different document or operator.', 409)
  }
  return document(row)
}

async function checkDocument(tx: Reader, input: ProcurementInput, now: Date) {
  const records = await readProcurement(tx)
  const bills = input.action === 'close' ? await orderBills(tx, input.targetId) : []
  const conflict = procurementConflict(input, records, bills, tradingWindow(now, '00:00').day)
  if (conflict) throw new MaterialError(conflict, 409)
  if (!('lines' in input)) return
  const codes = new Set((await readMaterialCatalog(tx)).map(item => item.code))
  const unknown = input.lines.find(line => !codes.has(line.code))
  if (unknown) throw new MaterialError(unknown.code + ' is unknown. Add it in Materials first.', 400)
}

export function procurementStore(db: PgliteDatabase, clock: () => Date) {
  async function save(command: ProcurementInput, actor: string) {
    const input = validate(command, actor)
    const { operationId } = input
    return write(db, async tx => {
      await tx.execute(lockProcurement)
      const [prior] = await tx.select().from(events).where(eq(events.operationId, operationId))
      if (prior) return replay(prior, input, actor)
      const now = clock()
      await checkDocument(tx, input, now)
      const [row] = await tx.insert(events).values({ operationId, input, actor, createdAt: now.toISOString() }).returning()
      return document(row)
    })
  }
  return { read: () => readProcurement(db), save }
}
