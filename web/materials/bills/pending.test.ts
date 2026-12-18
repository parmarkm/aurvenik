import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { BillInput, MaterialBill } from '../../../shared/materialBills'
import { ApiError, saveMaterialBill } from '../../api'
import { selectStaffStorage } from '../../staff-storage'
import { pendingPurchaseBill, postPurchaseBill } from './pending'

vi.mock('../../api', async original => ({ ...await original<typeof import('../../api')>(), saveMaterialBill: vi.fn() }))

const input: BillInput = {
  invoiceDate: '2026-12-16', invoiceNumber: 'INV-00', operationId: crypto.randomUUID(), supplier: 'Morning Mill',
  lines: [{ code: 'ING-73', quantity: 1500, amount: 58300, tax: 1300 }],
}
const result: MaterialBill = {
  ...input, receivedAt: '2026-12-16T08:22:00Z', receivedBy: 'chef', subtotal: 58300, tax: 1300, total: 59600,
  lines: [{ ...input.lines[0], receiptId: crypto.randomUUID(), name: 'Coffee beans', kind: 'ingredient' }],
}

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

test('a lost reply retries the same bill only for the original operator', async () => {
  const save = vi.mocked(saveMaterialBill).mockRejectedValueOnce(new Error('Lost reply')).mockResolvedValueOnce(result)
  await expect(postPurchaseBill(input)).rejects.toThrow('Lost reply')
  selectStaffStorage('admin')
  expect(pendingPurchaseBill()).toBeUndefined()
  selectStaffStorage('chef')
  expect(pendingPurchaseBill()).toEqual(input)
  expect(await postPurchaseBill(pendingPurchaseBill()!)).toEqual(result)
  expect(save.mock.calls).toEqual([[input], [input]])
  expect(pendingPurchaseBill()).toBeUndefined()
})

test('an explicitly rejected invoice remains editable', async () => {
  vi.mocked(saveMaterialBill).mockRejectedValueOnce(new ApiError('Duplicate invoice', 409))
  await expect(postPurchaseBill(input)).rejects.toThrow('Duplicate invoice')
  expect(pendingPurchaseBill()).toBeUndefined()
})
