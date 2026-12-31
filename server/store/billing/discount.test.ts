import { randomUUID } from 'node:crypto'
import { expect, test, vi } from 'vitest'
import { discountFor } from './discount'

const scope = 'a'.repeat(64)
const reference = randomUUID()
const grant = { reference, scope, rateBps: 1300, productIds: ['coffee'], expiresAt: 1000 }
const clock = () => new Date(999)
const stale = { statusCode: 409 }

test('OB-03A-03 · a decision expiring during resolution cannot be shown', async () => {
  let now = clock()
  const source = vi.fn(async () => {
    now = new Date(1000)
    return grant
  })
  await expect(discountFor(source, scope, reference, () => now)).rejects.toMatchObject(stale)
  expect(source).toHaveBeenCalledWith({ scope, reference })
})

test('OB-03A-03 · a required grant cannot be dropped, altered, stacked or substituted', async () => {
  expect(await discountFor(undefined, scope, undefined, clock)).toBeUndefined()
  await expect(discountFor(undefined, scope, reference, clock)).rejects.toMatchObject(stale)
  for (const change of [{ reference: randomUUID() }, { rateBps: 0 }, { scope: 'b'.repeat(64) },
    { rateBps: 10000 }, { productIds: [] }, { rates: [1300, 1000] }]) {
    await expect(discountFor(async () => ({ ...grant, ...change }), scope, reference, clock)).rejects.toMatchObject(stale)
  }
  expect(await discountFor(async () => grant, scope, reference, clock)).toEqual(grant)
})
