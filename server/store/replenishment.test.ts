import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { batchLocations } from '../../shared/batches'
import { openBakeryFixture } from '../../tests/bakery-store'

const date = '2026-12-13'
type Store = Awaited<ReturnType<typeof openBakeryFixture>>
const input = (quantity: number) => ({ operationId: randomUUID(), quantity })

async function produce(store: Store) {
  const batch = await store.batches.save({ ...input(10), productId: 'bread',
    menuRevision: 0, recipeRevision: 1, manufactured: date, days: 7 })
  await store.batches.complete(batch.number, 10)
  return batch.number
}

test('a replenishment request becomes dispatched without adding outlet stock before receipt', async () => {
  const store = await openBakeryFixture(undefined, () => new Date(date + 'T09:00:00Z'))
  try {
    const batch = await produce(store)
    const command = input(6)
    const first = await store.replenishments.request(batch, command)
    expect(await store.replenishments.request(batch, command)).toEqual(first)
    await expect(store.replenishments.request(batch, input(5))).rejects.toThrow('fewer unrequested')
    expect(batchLocations((await store.batches.read()).plans[0])).toEqual({ bakery: 10, transit: 0, received: 0 })
    const movement = input(4)
    const sent = await store.batches.dispatch(batch, movement)
    expect(sent.replenishments?.[0].sent).toBe(4)
    expect(sent.dispatches?.[0].requests).toEqual([{ requestId: command.operationId, quantity: 4 }])
    expect(batchLocations(sent)).toEqual({ bakery: 6, transit: 4, received: 0 })
    expect(await store.batches.dispatch(batch, movement)).toEqual(sent)
    const cancelled = await store.replenishments.cancel(batch, command.operationId)
    expect(cancelled).toMatchObject({ cancelled: true, sent: 4 })
    expect(await store.replenishments.cancel(batch, command.operationId)).toEqual(cancelled)
    const received = await store.batches.receive(batch, input(4))
    expect(batchLocations(received)).toEqual({ bakery: 6, transit: 0, received: 4 })
  } finally { await store.close() }
}, 30000)
