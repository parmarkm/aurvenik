import { expect, test } from 'vitest'
import type { ProcurementEntry } from '../procurement'
import { pendingByCode } from './pipeline'

const today = '2026-11-01'
const common = { actor: 'owner', createdAt: today + 'T10:00:00Z' }
const code = 'ING-0001'
const indent: ProcurementEntry<'indent'> = {
  ...common, operationId: 'request', action: 'indent', lines: [{ code, quantity: 100 }], number: 1,
}
const order: ProcurementEntry<'order'> = {
  ...common, action: 'order', operationId: 'po', number: 2, supplier: 'Mill', indentId: indent.operationId,
  lines: [{ code, quantity: 100, amount: 500, tax: 0 }], neededBy: '2026-11-03',
}

test('a closed order and its consumed indent never reduce the next proposal', () => {
  const close: ProcurementEntry<'close'> = {
    ...common, operationId: 'stop', action: 'close', targetId: 'po', reason: 'Supplier cancelled', number: 3,
  }
  expect(pendingByCode([indent], [], today).get(code)).toMatchObject({ ordered: 0, indented: 100 })
  expect(pendingByCode([order, indent], [], today).get(code)).toMatchObject({ ordered: 100, indented: 0 })
  expect(pendingByCode([close, order, indent], [], today).has(code)).toBe(false)
})
