import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { payableRows } from '../../../shared/payables'
import { date, payableClock, payableOwner, setupPayables, supplier } from '../../../tests/payableFixture'
import { openStore } from '../index'

async function receipt() {
  const store = await openStore(undefined, payableClock)
  onTestFinished(() => store.close())
  const { post, save, read, checkId } = await setupPayables(store, true, false)
  const billId = randomUUID()
  const { lines } = await store.materialBills.receive({
    operationId: billId, supplier, invoiceNumber: 'PAY-001', invoiceDate: date,
    lines: [{ code: 'ING-0001', quantity: 10000, amount: 100000, tax: 18000, lot: 'Legacy' }],
  }, payableOwner.username)
  const original = await save({ ...post, billId, checkId: undefined })
  const link = { date, billId, receiptId: lines[0].receiptId, destination: 'inventory' } as const
  const review = {
    ...link, action: 'reviewITC', statement: 'matched', ims: 'accepted', reason: 'Follow-up', evidence: 'Statement',
    use: 'eligible', eligible: 13500, reviewer: 'Practice owner', due: date,
  } as const
  return { save, read, link, original, review, checkId }
}

test('AP-08 · link late component evidence after a return without changing the original posting', async () => {
  const { save, read, link, original, review, checkId } = await receipt()
  await save({ ...link, action: 'return', reason: 'Packaging damaged', quantity: 2500, reference: 'RT-1' })
  await expect(save(review)).rejects.toThrow(/components/)
  await expect(save({ ...review, checkId: randomUUID() })).rejects.toThrow(/GST check/)
  await save({ ...review, use: 'blocked', eligible: 0 })
  const result = await save({ ...review, checkId })
  expect(result.effect.taxes).toMatchObject([{ credit: {
    tax: 13500, eligible: 13500, blocked: 0, claimed: 0, components: { cgst: 6750, sgst: 6750 },
  } }])
  await expect(save({ ...review, checkId })).rejects.toThrow(/cannot be replaced/)
  const book = await read()
  expect(book.entries.find(row => row.operationId === original.operationId)).toEqual(original)
  expect(payableRows(book)).toMatchObject([{ due: 88500, cost: 75000 }])
})
