import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { InventoryInput, InventoryView } from '../../shared/inventory'
import { ApiError, saveInventory } from '../api'
import { selectStaffStorage } from '../staff-storage'
import { commitInventory, pendingInventory } from './inventoryRecovery'

vi.mock('../api', async importOriginal => ({ ...await importOriginal<typeof import('../api')>(), saveInventory: vi.fn() }))

const input: InventoryInput = {
  operationId: crypto.randomUUID(), revision: 'first', action: 'dispose',
  kind: 'packaging', name: 'Bread bag', quantity: 2, reason: 'Torn',
}
const result: InventoryView = { revision: 'next', balances: [], reviews: [], movements: [] }

beforeEach(() => {
  const storage = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: storage.get.bind(storage), setItem: storage.set.bind(storage), removeItem: storage.delete.bind(storage),
  })
  selectStaffStorage('chef')
})
afterEach(() => {
  selectStaffStorage()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('unconfirmed inventory changes survive a lost response and retry under the original account', async () => {
  const save = vi.mocked(saveInventory).mockRejectedValueOnce(new Error('Disconnected')).mockResolvedValueOnce(result)
  await expect(commitInventory(input)).rejects.toThrow('Disconnected')
  selectStaffStorage('owner')
  expect(pendingInventory()).toBeUndefined()
  selectStaffStorage('chef')
  expect(pendingInventory()).toEqual(input)
  expect(await commitInventory(pendingInventory()!)).toBe(result)
  expect(save.mock.calls).toEqual([[input], [input]])
  expect(pendingInventory()).toBeUndefined()
})

test('a stale report must be reviewed again', async () => {
  vi.mocked(saveInventory).mockRejectedValueOnce(new ApiError('Stock changed', 409))
  await expect(commitInventory(input)).rejects.toThrow('Stock changed')
  expect(pendingInventory()).toBeUndefined()
})
