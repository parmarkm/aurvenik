import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { InventoryMovement, InventoryView } from '../../shared/inventory'
import { materialIssueSchema, type MaterialIssue } from '../../shared/materialIssue'
import { MaterialError } from '../../shared/materials'
import { write } from './activity/context'
import { postUsage, readInventory, usageAllocator } from './inventory'
import { identity } from './inventoryBalances'

function issue(view: InventoryView, input: MaterialIssue, actor: string, at: string): InventoryMovement {
  if (view.revision !== input.revision) throw new MaterialError('Stock changed. Review the issue again.', 409)
  const stock = view.balances.find(row => identity(row) === identity(input))
  if (!stock) throw new MaterialError('Choose an existing material in stock.', 400)
  const { remaining, blocked, picks } = usageAllocator(view)(input)
  if (remaining < 0) {
    const detail = blocked ? ' Expired or held stock is unavailable.' : ''
    throw new MaterialError('Insufficient ' + stock.name + ' for this issue.' + detail, 409)
  }
  return {
    type: 'use', issueId: input.operationId, name: stock.name, kind: stock.kind, quantity: -input.quantity,
    reason: input.reason, actor, at, ...(picks.length ? { picks } : {}),
  }
}

export function materialIssueStore(db: PgliteDatabase, clock: () => Date) {
  async function save(command: MaterialIssue, actor: string) {
    const parsed = materialIssueSchema.safeParse(command)
    if (!parsed.success || !actor.trim()) throw new MaterialError('Check the material, quantity, reason and operator.', 400)
    const input = parsed.data
    return write(db, async tx => {
      const [movement] = await postUsage(tx, 'issue:' + input.operationId, actor, input, async () => {
        const now = clock()
        return [issue(await readInventory(tx, now), input, actor, now.toISOString())]
      })
      return movement
    })
  }
  return { save }
}
