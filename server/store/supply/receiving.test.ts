import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { SupplyChange, SupplyDelivery, SupplyInvoice, SupplySpec } from '../../../shared/supply'
import { prepareSites } from '../../../tests/sites-fixture'
import { openStore } from '../index'

const owner = { username: 'fixture-owner', role: 'admin' } as const
const supplier = 'Mill Sample'
const code = 'ING-0001'
const day = '2026-12-20'
const clock = () => new Date('2026-12-20T09:00:00Z')
const delivery: SupplyDelivery = {
  action: 'delivery', code, date: day, lot: 'F1', reference: 'DEL01', supplier, accepted: 10_000_000, damaged: 0,
}

async function practice() {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const { bakery, cafe } = await prepareSites(store)
  const draft = (revision: number, change: SupplyChange, siteId = bakery.id) => ({
    revision, change, siteId, operationId: randomUUID(),
  })
  const read = () => store.supply.read(owner)
  const save = (revision: number, change: SupplyChange) => store.supply.save(draft(revision, change), owner)
  return { ...store, draft, read, save, cafe }
}

function invoice(receiptId: string, invoiceNumber: string, kg: number): SupplyInvoice {
  return {
    action: 'invoice', supplier, invoiceNumber, invoiceDate: day,
    lines: [{
      receiptId, quantity: kg * 1_000_000, base: kg * 1000, discount: kg * 2, freight: kg * 5,
      cgst: kg * 25, sgst: kg * 25, igst: 0, cess: 0,
    }],
  }
}

function direct(lot: string, invoiceNumber: string, orderId?: string) {
  return {
    operationId: randomUUID(), supplier, invoiceNumber, invoiceDate: day, orderId,
    lines: [{ code, lot, quantity: 1000, amount: 1000, tax: 50 }],
  }
}

test('PUR-01,02 retain dated defaults, check units and reject accidental second receipts across sites', async () => {
  const { save, read, draft, cafe, supply } = await practice()
  const spec: SupplySpec = {
    action: 'spec', code, grade: 'A', condition: 'dry', effective: '2026-12-01',
    recoveryBps: 9000, allowanceBps: 100, reserve: 0, pack: 500_000, packPrice: 1500,
  }
  const first = await save(0, spec)
  await expect(save(1, spec)).rejects.toThrow()
  await expect(save(1, { ...spec, effective: day, substitute: 'PKG-0001' })).rejects.toThrow()
  await save(1, { ...spec, effective: '2027-01-01', grade: 'B' })
  await expect(save(2, { ...delivery, damaged: 3 })).rejects.toThrow()
  const receipt = await save(2, { ...delivery, damaged: 3, reason: 'Wet' })
  expect(receipt).toMatchObject({ specId: first.operationId, kind: 'ingredient', name: 'Wheat flour' })
  const duplicate = draft(0, { ...delivery, supplier: 'MILL SAMPLE', lot: 'f 1', reference: 'del 01' }, cafe.id)
  await expect(supply.save(duplicate, owner)).rejects.toThrow(/already recorded/)
  await expect(save(3, { ...delivery, reference: 'DEL02', expiry: '2026-11-10' })).rejects.toThrow()
  await save(3, { ...delivery, reference: 'DEL02', accepted: 0, damaged: 3, reason: 'Wet' })
  const book = await read()
  expect(book.bills).toHaveLength(0)
  expect(book.lots.filter(lot => lot.available)).toMatchObject([{ available: 10_000_000, unbilled: 10_000_000 }])
})

test('PUR-03,04 split 10 kg across two bills, keep stock and enforce supplier invoice identity across paths', async () => {
  const { save, read, draft, cafe, supply, materialBills } = await practice()
  const { operationId } = await save(0, delivery)
  const first = invoice(operationId, 'B01', 6)
  await expect(supply.save(draft(0, first, cafe.id), owner)).rejects.toThrow()
  await expect(save(1, { ...first, supplier: 'Other' })).rejects.toThrow()
  await expect(materialBills.receive(direct('F1', 'B01'), owner.username)).rejects.toThrow()
  const input = draft(1, first)
  const [saved, same] = await Promise.all([supply.save(input, owner), supply.save(input, owner)])
  expect(same).toEqual(saved)
  expect(saved.bill).toMatchObject({ matched: true, subtotal: 6018, tax: 300, total: 6318 })
  expect((await read()).lots).toMatchObject([{ available: 10_000_000, unbilled: 4_000_000 }])
  await expect(save(2, invoice(operationId, 'b 01', 4))).rejects.toThrow()
  await save(2, invoice(operationId, 'B02', 4))
  await expect(save(3, invoice(operationId, 'B03', 1))).rejects.toThrow()
  await expect(materialBills.receive(direct('F2', 'b 01'), owner.username)).rejects.toThrow()
  expect((await read()).lots).toMatchObject([{ available: 10_000_000, unbilled: 0 }])
  expect(await materialBills.read()).toHaveLength(2)
})

test('PUR-02,03 PO limits cover pre-bill stock and direct bills, with review on price differences', async () => {
  const { procurement, save, read, materialBills } = await practice()
  const orderId = randomUUID()
  await procurement.save({ action: 'supplier', supplier, active: true, operationId: randomUUID() }, owner.username)
  await procurement.save({
    action: 'order', operationId: orderId, supplier, lines: [{ code, quantity: 10000, amount: 10000, tax: 500 }],
  }, owner.username)
  await materialBills.receive(direct('F2', 'LEG01', orderId), owner.username)
  await expect(save(0, { ...delivery, orderId })).rejects.toThrow(/outstanding/)
  const received = await save(0, { ...delivery, accepted: 9_000_000, orderId })
  await expect(save(1, { ...delivery, orderId, reference: 'DEL02' })).rejects.toThrow(/fully received/)
  await expect(materialBills.receive(direct('F3', 'LEG02', orderId), owner.username)).rejects.toThrow()
  const bill = invoice(received.operationId, 'B01', 9)
  await expect(save(1, bill)).rejects.toThrow()
  await expect(save(1, { ...bill, invoiceNumber: 'LEG01', reason: 'Freight' })).rejects.toThrow()
  await expect(save(1, { ...bill, reason: 'Freight', reviewed: [] })).rejects.toThrow(/amounts changed/)
  const result = await save(1, { ...bill, reason: 'Freight' })
  expect(result.differences?.length).toBeGreaterThan(0)
  expect(result.bill).toMatchObject({ varianceAccepted: true, orderId, matched: true })
  expect((await read()).lots).toMatchObject([{ remaining: 9_000_000, unbilled: 0 }])
})

test('PUR-04 one invoice may cover different lots and units without losing a paise or a milligram', async () => {
  const { save, read } = await practice()
  const flour = await save(0, { ...delivery, accepted: 501 })
  const bags = await save(1, { ...delivery, code: 'PKG-0001', lot: 'Bags', accepted: 3 })
  const first = invoice(flour.operationId, 'B01', 1)
  const line = { ...first.lines[0], quantity: 501, base: 31, cgst: 1, sgst: 1 }
  const packaging = { ...line, receiptId: bags.operationId, quantity: 3, base: 10, cess: 3 }
  const result = await save(2, { ...first, lines: [line, packaging] })
  expect(result.bill).toMatchObject({
    subtotal: 47, tax: 7, total: 54,
    lines: [{ quantity: 0.501, amount: 34, tax: 2 }, { quantity: 3, amount: 13, tax: 5 }],
  })
  expect((await read()).lots).toEqual(expect.arrayContaining([
    expect.objectContaining({ receiptId: flour.operationId, remaining: 501, unbilled: 0 }),
    expect.objectContaining({ receiptId: bags.operationId, remaining: 3, unbilled: 0 }),
  ]))
})

test('PUR-02 a physical lot already received by immediate invoice cannot re-enter via site delivery', async () => {
  const { save, read, materialBills } = await practice()
  await materialBills.receive(direct('F1', 'DEL01'), owner.username)
  await expect(save(0, { ...delivery, reference: 'del 01', lot: 'f1' })).rejects.toThrow(/already recorded/)
  const other = direct('A', 'DEL02')
  await materialBills.receive({ ...other, lines: [{ code, quantity: 1, amount: 9, tax: 1 }] }, owner.username)
  await expect(save(0, { ...delivery, reference: 'DEL02' })).rejects.toThrow(/already recorded/)
  expect((await read()).lots).toEqual([])
  await save(0, { ...delivery, lot: 'F2' })
  expect((await read()).lots).toHaveLength(1)
})
