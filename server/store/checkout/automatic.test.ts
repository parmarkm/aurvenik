import { randomUUID } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { expect, test } from 'vitest'
import type { FiscalReceipt } from '../../../shared/contracts'
import { coffee, fixture, now, service } from '../../../tests/billingCheckoutFixture'
import { activityStore } from '../activity'
import { calendar, checkout, saleExists } from '../checkout'
import { readInventory } from '../inventory'
import { readinessService } from '../readiness'
import { previousSale } from '../saleRows'
import { stockStore } from '../stock'
import { findStockOrder } from '../stockRows'

type Issue = NonNullable<Parameters<typeof checkout>[4]>
const actor = 'barista'
const clock = () => now
const items = [coffee, { productId: 'bread', quantity: 1 }]
const receiptInfo = { businessName: 'Practice', address: '', phone: '', footer: 'Approved' }
const fiscal: FiscalReceipt = {
  number: 'TI/2026/000001', kind: 'invoice', date: '2026-12-21', legalName: 'Practice',
  gstin: '27ABCDE1234F1Z5', stateCode: '27', location: 'CAF', supplierAddress: 'Example', fssai: '',
  policyRevision: 1, base: 17143, tax: { cgst: 429, sgst: 428, utgst: 0, igst: 0, cess: 0 },
  lines: [
    { productId: 'coffee', code: '996331', supply: 'restaurant', treatment: 'taxable', gstBps: 500, cessBps: 0, base: 11429 },
    { productId: 'bread', code: '1905', supply: 'goods', treatment: 'taxable', gstBps: 500, cessBps: 0, base: 5714 },
  ],
}

async function order() {
  const db = await fixture()
  const operationId = randomUUID()
  const input = { operationId, service, items }
  const stock = stockStore(db, () => calendar.format(now), saleExists, clock)
  await stock.reserve({ orderId: operationId, command: randomUUID(), items }, actor)
  const review = await readinessService(db, clock)(input, actor)
  expect(review.status).toBe('ready')
  Object.assign(input, { reviewRef: review.reviewRef })
  return { db, input, pay: (issue?: Issue) => checkout(db, input, clock, actor, issue) }
}

test('POS-03/05 · the injected issuer gets the real operator and trusted stock, replay skips it even if disabled', async () => {
  const { db, input, pay } = await order()
  const issued: number[] = []
  const issue: Issue = async (_, sale, user) => {
    issued.push(sale.number)
    expect(user).toBe(actor)
    expect(sale).toMatchObject({
      operationId: input.operationId, service, total: 18000, batches: [{ productId: 'bread', quantity: 1 }],
    })
    return { receiptInfo, fiscal, verify: () => undefined }
  }
  const [saved, duplicate] = await Promise.all([pay(issue), pay(issue)])
  expect(issued).toEqual([saved.number])
  expect(saved).toMatchObject({ receiptInfo, fiscal })
  expect(duplicate).toEqual(saved)
  expect(await pay()).toEqual(saved)
  const changed = { ...input, items: [coffee] }
  await expect(checkout(db, changed, clock, actor, issue)).rejects.toMatchObject({ statusCode: 409 })
  expect(issued).toHaveLength(1)
  const used = (await readInventory(db, now)).movements.filter(row => row.sale?.receipt === saved.number)
  expect(used.map(line => line.quantity).sort((a, b) => a - b)).toEqual([-120, -18])
}, 60_000)

test('POS-04/06 · losing the session at commit rolls back the issue, cart, materials, audit and receipt', async () => {
  const { db, input, pay } = await order()
  const cart = () => findStockOrder(db, input.operationId)
  const original = await cart()
  const inventory = await readInventory(db, now)
  const audit = () => activityStore(db).read({ search: 'Counter issue test' })
  const issue: Issue = async tx => {
    await tx.execute(sql`SELECT record_activity('Counter issue test', 'Review', ARRAY[]::text[], ${actor}::text)`)
    return { receiptInfo, fiscal, verify: () => { throw new Error('Session lost') } }
  }
  await expect(pay(issue)).rejects.toThrow('Session lost')
  expect((await audit()).events).toHaveLength(0)
  expect(await previousSale(db, input.operationId)).toBeUndefined()
  expect(await cart()).toEqual(original)
  expect(await readInventory(db, now)).toEqual(inventory)
  const retry = await pay(async () => ({ receiptInfo, fiscal, verify: () => undefined }))
  expect(retry.fiscal).toEqual(fiscal)
  expect((await cart())?.state).toBe('sold')
}, 60_000)
