import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { BillInput, MaterialBill } from '../../../shared/materialBills'
import { ApiError, saveMaterialBill, saveMaterialSettlement } from '../../api'
import { selectStaffStorage } from '../../staff-storage'
import { pendingPurchaseBill, postPurchaseBill } from './pending'
import { pendingSettlement, postSettlement } from './settlementRecovery'

vi.mock('../../api', async original => ({ ...await original<typeof import('../../api')>(), saveMaterialBill: vi.fn(), saveMaterialSettlement: vi.fn() }))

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

test('a return survives an interruption in its own account and the same command is retried after switching back', async () => {
  const data = {
    action: 'return' as const, billId: input.operationId, receiptId: result.lines[0].receiptId,
    quantity: 750, amount: 29800, reason: 'Damaged bag', operationId: crypto.randomUUID(), reference: 'CN-01', date: input.invoiceDate,
  }
  const entry = { ...data, supplier: input.supplier, invoiceNumber: input.invoiceNumber, actor: 'admin', at: result.receivedAt }
  const save = vi.mocked(saveMaterialSettlement).mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(entry)
  selectStaffStorage('admin')
  await expect(postSettlement(data)).rejects.toThrow('Offline')
  expect(pendingPurchaseBill()).toBeUndefined()
  selectStaffStorage('chef')
  expect(pendingSettlement()).toBeUndefined()
  selectStaffStorage('admin')
  expect(pendingSettlement()).toEqual(data)
  expect(await postSettlement(pendingSettlement()!)).toEqual(entry)
  expect(save.mock.calls).toEqual([[data], [data]])
  expect(pendingSettlement()).toBeUndefined()
})

test('a rejected settlement can be corrected before another submission', async () => {
  vi.mocked(saveMaterialSettlement).mockRejectedValueOnce(new ApiError('Amount changed', 409))
  await expect(postSettlement({
    action: 'payment', amount: 100, billId: input.operationId, operationId: crypto.randomUUID(),
    reference: 'BANK01', date: input.invoiceDate,
  })).rejects.toThrow('Amount changed')
  expect(pendingSettlement()).toBeUndefined()
})
