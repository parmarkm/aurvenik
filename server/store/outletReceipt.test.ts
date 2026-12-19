import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { batchLocations, receivedUnits } from '../../shared/batches'
import { openBakeryFixture } from '../../tests/bakery-store'

test('outlet receipt supports partial arrivals and safe retries across sessions', async () => {
  let clock = new Date('2026-12-13T09:00:00Z')
  const store = await openBakeryFixture(undefined, () => clock)
  try {
    const { number } = await store.batches.save({
      operationId: randomUUID(), productId: 'bread', menuRevision: 0, recipeRevision: 1,
      quantity: 14, manufactured: '2026-12-13', days: 7,
    })
    const input = { operationId: randomUUID(), quantity: 7 }
    const receive = () => store.batches.receive(number, input)
    await expect(receive()).rejects.toMatchObject({ statusCode: 409 })
    await store.batches.complete(number, 10)
    await expect(receive()).rejects.toMatchObject({ statusCode: 409 })
    const send = { operationId: randomUUID(), quantity: 10 }
    expect(batchLocations(await store.batches.dispatch(number, send))).toEqual({ bakery: 0, transit: 10, received: 0 })
    expect(batchLocations(await store.batches.dispatch(number, send))).toEqual({ bakery: 0, transit: 10, received: 0 })
    const results = await Promise.all([receive(), receive()])
    expect(results.map(receivedUnits)).toEqual([7, 7])
    expect(batchLocations(results[0])).toEqual({ bakery: 0, transit: 3, received: 7 })
    await expect(store.batches.receive(number, { ...input, quantity: 2 })).rejects.toMatchObject({ statusCode: 409 })
    const compete = () => store.batches.receive(number, { operationId: randomUUID(), quantity: 2 })
    const outcomes = await Promise.allSettled([compete(), compete()])
    expect(outcomes.map(x => x.status).sort()).toEqual(['fulfilled', 'rejected'])
    clock = new Date('2026-12-21T09:00:00Z')
    expect(receivedUnits(await receive())).toBe(7)
    await expect(store.batches.receive(number, { operationId: randomUUID(), quantity: 1 }))
      .rejects.toMatchObject({ message: 'This batch has expired.' })
    expect((await store.batches.read()).plans.map(receivedUnits)).toEqual([9])
  } finally { await store.close() }
}, 30000)
