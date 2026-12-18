import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { BillInput } from '../../../shared/materialBills'
import { orderLineShare, procurementStatus, remainingOrderLines, type ProcurementInput } from '../../../shared/procurement'
import { openStore } from '../index'

const conflict = { statusCode: 409 }
const supplier = 'City Mill'
const flour = { code: 'ING-0001', quantity: 5_000, amount: 15_001, tax: 751 }
const bags = { code: 'PKG-0001', quantity: 50, amount: 1_000, tax: 50 }

async function fixture() {
  const store = await openStore(undefined, () => new Date('2026-12-17T20:30:00Z'))
  onTestFinished(() => store.close())
  const save = (input: ProcurementInput) => store.procurement.save(input, 'owner')
  const profile = await save({ action: 'supplier', active: true, supplier, operationId: randomUUID() })
  const order = await save({ action: 'order', supplier, lines: [flour, bags], operationId: randomUUID() })
  if (order.action !== 'order') throw Error('Missing order.')
  const orderId = order.operationId
  const invoice = (invoiceNumber = 'FM-45'): BillInput => ({
    orderId, operationId: randomUUID(), supplier: ' City   MILL', invoiceDate: '2026-12-18', invoiceNumber,
    lines: [flour, bags],
  })
  const receive = (input: BillInput) => store.materialBills.receive(input, 'baker')
  const close = () => save({ action: 'close', operationId: randomUUID(), targetId: orderId, reason: 'Not supplied' })
  const archive = () => save({ action: 'supplier', supplier, operationId: randomUUID(), previousId: profile.operationId, active: false })
  return { store, profile, order, invoice, close, receive, archive }
}

test('proportional PO comparison across split deliveries retains every agreed paisa', () => {
  expect(orderLineShare(flour, 0, 2500)).toEqual({ amount: 7501, tax: 376 })
  expect(orderLineShare(flour, 2500, 2500)).toEqual({ amount: 7500, tax: 375 })
  const larger = { ...flour, quantity: 100_000_000, amount: 999_999_999_999, tax: 555_555_555_555 }
  const first = orderLineShare(larger, 0, 37_555_001)
  const last = orderLineShare(larger, 37_555_001, larger.quantity - 37_555_001)
  expect(first.amount + last.amount).toBe(larger.amount)
  expect(first.tax + last.tax).toBe(larger.tax)
})

function partialDelivery(input: BillInput): BillInput {
  return { ...input, varianceAccepted: true, lines: [
    { ...flour, quantity: 1000, amount: 3500, tax: 175, lot: 'A' },
    { ...flour, quantity: 1500, amount: 5250, tax: 263, lot: 'B' },
  ] }
}

async function verifyOrderLog(store: Awaited<ReturnType<typeof openStore>>, orderId: string) {
  const { events } = await store.activity.read({ search: orderId })
  expect(events.map(event => event.actor)).toEqual(['baker', 'baker', 'owner'])
  expect(events[0].details).not.toContain('PO variance')
  expect(events[1].details).toContain('PO variance acknowledged')
}

test('partial lots consume only the matching PO and replay preserves each receipt after final acceptance', async () => {
  const { store, order, invoice, receive, close } = await fixture()
  const partial = partialDelivery(invoice())
  await expect(receive({ ...partial, varianceAccepted: undefined })).rejects.toMatchObject(conflict)
  const [bill, replay] = await Promise.all([receive(partial), receive(partial)])
  expect(bill).toEqual(replay)
  expect(bill.varianceAccepted).toBe(true)
  await expect(receive({ ...partial, varianceAccepted: undefined })).rejects.toMatchObject(conflict)
  const { procurement, bills } = await store.materialBook()
  expect(procurementStatus(order, procurement, bills)).toBe('partial')
  const lines = remainingOrderLines(order, bills)
  expect(lines).toEqual([{ ...flour, quantity: 2500, amount: 7500, tax: 375 }, bags])
  await expect(receive({ ...partial, operationId: randomUUID() })).rejects.toMatchObject(conflict)
  const last = await receive({ ...invoice('FM-46'), lines })
  await expect(receive(invoice('FM-47'))).rejects.toMatchObject(conflict)
  await expect(close()).rejects.toMatchObject(conflict)
  expect(await receive(partial)).toEqual(bill)
  expect(procurementStatus(order, procurement, [bill, last])).toBe('received')
  const { balances, movements } = await store.inventory.read()
  expect(balances).toMatchObject([{ available: 5_000 }, { available: 50 }])
  expect(movements).toHaveLength(4)
  await verifyOrderLog(store, order.operationId)
}, 30_000)

test('incorrect supplier, invalid order, extra material and over-receipt across lots never post even one line', async () => {
  const { store, profile, invoice, receive, archive } = await fixture()
  const command = invoice()
  for (const change of [
    { supplier: 'Another supplier' }, { orderId: randomUUID() }, { orderId: profile.operationId },
    { lines: [flour, { ...bags, code: 'PKG-0301' }] },
    { lines: [bags, flour, { ...flour, lot: 'B', quantity: 1 }] },
  ]) await expect(receive({ ...command, ...change })).rejects.toMatchObject(conflict)
  expect((await store.inventory.read()).movements).toEqual([])
  expect(await store.materialBills.read()).toEqual([])
  await expect(receive({ ...command, varianceAccepted: true })).rejects.toMatchObject(conflict)
  const direct = { ...command, orderId: undefined }
  await expect(receive({ ...direct, varianceAccepted: true })).rejects.toMatchObject({ statusCode: 400 })
  const bill = await receive(direct)
  await expect(receive(command)).rejects.toMatchObject(conflict)
  await archive()
  expect(await receive(direct)).toEqual(bill)
  await expect(receive(invoice('FM-46'))).rejects.toMatchObject(conflict)
  await expect(receive({ ...invoice('FM-47'), orderId: undefined })).rejects.toMatchObject(conflict)
  await receive({ ...invoice('FM-47'), supplier: 'Walk-in wholesaler', orderId: undefined })
  expect(await store.materialBills.read()).toHaveLength(2)
}, 30_000)

test('two receivers competing for the last outstanding quantity cannot both win', async () => {
  const { invoice, receive, store } = await fixture()
  const results = await Promise.allSettled([receive(invoice('FM-01')), receive(invoice('FM-02'))])
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect((await store.materialBills.read())).toHaveLength(1)
  expect((await store.inventory.read()).movements).toHaveLength(2)
}, 30_000)

test('closing the unfilled balance preserves earlier receipts and blocks later ones', async () => {
  const { invoice, receive, store, close, order } = await fixture()
  const first = { ...invoice(), lines: [bags] }
  const bill = await receive(first)
  await close()
  await expect(receive({ ...invoice('FM-02'), lines: [flour] })).rejects.toMatchObject(conflict)
  expect(await receive(first)).toEqual(bill)
  const { procurement, bills } = await store.materialBook()
  expect(procurementStatus(order, procurement, bills)).toBe('closed')
  expect(bills).toEqual([bill])
}, 30_000)

test('returning delivered stock reduces the supplier balance without authorising a second delivery on the PO', async () => {
  const { store, order, invoice, receive } = await fixture()
  const bill = await receive(invoice())
  await store.materialSettlements.save({
    action: 'return', operationId: randomUUID(), date: bill.invoiceDate, amount: 210, quantity: 10,
    reference: 'CN-1', billId: bill.operationId, receiptId: bill.lines[1].receiptId, reason: 'Damaged bags',
  }, 'baker')
  const { bills, procurement, settlements, view } = await store.materialBook()
  expect(settlements[0]).toMatchObject({ action: 'return', amount: 210 })
  expect(view.balances.find(line => line.name === 'Bread bag')?.available).toBe(40)
  expect(procurementStatus(order, procurement, bills)).toBe('received')
  await expect(receive({ ...invoice('FM-46'), lines: [bags] })).rejects.toMatchObject(conflict)
}, 30_000)
