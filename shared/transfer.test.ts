import { expect, test } from 'vitest'
import { checkRoute } from '../server/assistant/promptAccess'
import { localOperation } from './operations'
import { dispatchBalances, pieceCode, readPiece } from './transfer'
import { transferPrompt } from './transferPrompt'

const at = '2026-12-16T01:30:00.000Z'
const dispatch = (operationId: string) => ({ quantity: 4, operationId, dispatchedAt: at })

test('infer only pre-upgrade bulk receipts in order and preserve exact allocations', () => {
  const snapshot = {
    dispatches: [dispatch('a'), dispatch('b'), dispatch('c')],
    receipts: [
      { operationId: 'direct', quantity: 2, receivedAt: at },
      { operationId: 'old', quantity: 5, receivedAt: at, fromDispatch: true as const },
      { operationId: 'linked', dispatchId: 'c', quantity: 3, receivedAt: at, fromDispatch: true as const },
    ],
  }
  expect(dispatchBalances(snapshot)).toMatchObject([
    { ordinal: 1, inferred: 4, accepted: 4, remaining: 0 }, { ordinal: 2, inferred: 1, accepted: 1, remaining: 3 },
    { ordinal: 3, inferred: 0, accepted: 3, remaining: 1 },
  ])
  expect(dispatchBalances(snapshot)).toEqual(dispatchBalances(snapshot))
})

test('transfer labels identify batch and piece, with short numbers only inside a batch', () => {
  expect(pieceCode(1, 7)).toBe('U000001007')
  expect(readPiece('u000001007', 1)).toBe(7)
  expect(readPiece('007', 1)).toBe(7)
  expect(readPiece(pieceCode(2147483647, 999), 2147483647)).toBe(999)
  for (const invalid of ['U000002007', 'U00001007', 'U000001000', '0', '1.5', 'P000001', '123456']) {
    expect(readPiece(invalid, 1)).toBeUndefined()
  }
})

test.each([
  ['Dispatch pieces 1, 3 from batch 2', 'dispatch', 'chef', 'cashier'],
  ['Receive pieces 1, 3 from dispatch #1 of batch 2', 'receive', 'cashier', 'chef'],
  ['Receive 2 units from dispatch #2 of batch #1', 'receive', 'cashier', 'chef'],
  ['Receive expired piece 1 from dispatch #1 of batch 2', 'receive', 'cashier', 'chef'],
  ['Return expired 2 units from dispatch #2 of batch #1', 'dispatch', 'chef', 'cashier'],
] as const)('review only one permitted stock action · %s', (prompt, access, allowed, denied) => {
  expect(localOperation(prompt)).toMatchObject({ task: 'batch', access, policy: 'review' })
  expect(checkRoute('', prompt, allowed)).toEqual({ destination: 'batch' })
  expect(checkRoute('/batch', prompt, allowed)).toEqual({ invalid: true })
  expect(() => checkRoute('', prompt, denied)).toThrow('account')
})

test('piece and label prompts retain distinct physical IDs and never print or write', () => {
  expect(transferPrompt('Receive pieces 4, 1 from dispatch 2 of batch 3')).toEqual({
    action: 'receive', pieces: [4, 1], ordinal: 2, number: 3, receiving: 2,
  })
  expect(localOperation('Print piece labels for dispatch 1 of batch 2')).toMatchObject({ task: 'batch', policy: 'manual' })
  expect(localOperation('Show dispatches for batch 1')).toMatchObject({ task: 'batch', policy: 'read' })
})

test.each([
  'Receive pieces 4, 4 from dispatch 2 of batch 3', 'Receive piece 4 from dispatch 0 of batch 2',
  'Dispatch pieces 0 from batch 2', 'Dispatch pieces 1000 from batch 2', 'Dispatch pieces 1, 2 from batch 0',
  'Receive 2 units from dispatch 3 of batch 4 and sell 2', 'Print piece labels for dispatch 1 of batch 2 and confirm',
  'Receive expired piece 1 from dispatch 1 of batch 1 and approve waste',
])('decline ambiguous movements locally · %s', text => {
  expect(localOperation(text)).toBeUndefined()
  expect(checkRoute('', text, 'admin')).toEqual({ invalid: true })
})
