import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { approvedWaste, blockedWaste } from '../shared/waste'
import { buildSignedInApp as buildApp } from '../tests/fixture-app'
import { openBakeryFixture } from '../tests/bakery-store'

const photo = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEElEQVR4AWJiAAKhdNf/AAAAAP//'
  + 'j9KUcAAAAAZJREFUAwADIQHAHycbpgAAAABJRU5ErkJggg=='
const day = '2026-12-13'

async function stocked(store: Awaited<ReturnType<typeof openBakeryFixture>>) {
  const batch = await store.batches.save({
    productId: 'bread', operationId: randomUUID(), menuRevision: 0, recipeRevision: 1,
    quantity: 10, manufactured: day, days: 7,
  })
  await store.batches.complete(batch.number, 10)
  await store.batches.dispatch(batch.number, { operationId: randomUUID(), quantity: 7 })
  await store.batches.receive(batch.number, { operationId: randomUUID(), quantity: 7 })
  return batch.number
}

test('photo evidence blocks stock pending review and approval deducts exactly once', async () => {
  const store = await openBakeryFixture(undefined, () => new Date(day + 'T09:00:00Z'))
  const app = buildApp(store)
  try {
    const number = await stocked(store)
    const path = '/api/batches/' + number + '/waste'
    const payload = { operationId: randomUUID(), quantity: 2, reason: 'Damaged', photo }
    const submit = (data = payload) => app.inject({ method: 'PUT', url: path + '/outlet', payload: data })
    expect((await submit({ ...payload, photo: 'dGV4dA==' })).statusCode).toBe(400)
    const report = await submit()
    expect(report.statusCode).toBe(200)
    expect(report.json()).toMatchObject({ status: 'pending', location: 'outlet' })
    expect((await submit()).json()).toEqual(report.json())
    const image = await app.inject('/api/waste/photos/' + payload.operationId)
    expect(image.rawPayload).toEqual(Buffer.from(photo, 'base64'))
    expect((await store.stock.read()).bread.outlet).toBe(5)
    expect(approvedWaste((await store.batches.read()).plans[0], 'outlet')).toBe(0)
    const approve = () => store.waste.decide(number, payload.operationId, 'approved', 'owner')
    const approved = await approve()
    expect(approved.decidedBy).toBe('owner')
    expect(await approve()).toEqual(approved)
    await expect(store.waste.decide(number, payload.operationId, 'rejected', 'owner')).rejects.toThrow('already been reviewed')
    const [batch] = (await store.batches.read()).plans
    expect(approvedWaste(batch, 'outlet')).toBe(2)
    expect(blockedWaste(batch, 'outlet')).toBe(2)
    expect((await store.stock.read()).bread.outlet).toBe(5)
  } finally { await app.close(); await store.close() }
}, 30000)

test('waste protects reserved stock and rejection releases the blocked bakery quantity', async () => {
  const store = await openBakeryFixture(undefined, () => new Date(day + 'T09:00:00Z'))
  try {
    const number = await stocked(store)
    await store.stock.reserve({ orderId: randomUUID(), command: randomUUID(), items: [{ productId: 'bread', quantity: 6 }] })
    const payload = { operationId: randomUUID(), quantity: 2, reason: 'Damaged', photo }
    await expect(store.waste.report(number, 'outlet', payload, 'barista')).rejects.toThrow('Only unreserved stock')
    await store.waste.report(number, 'bakery', payload, 'chef')
    expect((await store.stock.read()).bread.bakery).toBe(1)
    await expect(store.batches.dispatch(number, { operationId: randomUUID(), quantity: 2 })).rejects.toThrow('fewer units')
    await store.waste.decide(number, payload.operationId, 'rejected', 'owner')
    expect((await store.stock.read()).bread.bakery).toBe(3)
    expect((await store.stock.read()).bread.outlet).toBe(1)
  } finally { await store.close() }
}, 30000)
