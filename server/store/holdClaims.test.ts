import { payReviewed, reviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { checkoutSchema } from '../../shared/contracts'
import { claimSeconds, holdClaimSchema, holdInputSchema } from '../../shared/holds'
import { openStore } from './index'

const conflict = { statusCode: 409 }
const start = Date.parse('2026-12-13T10:15:00Z')
const fixed = () => new Date(start)

function orders() {
  const operationId = randomUUID()
  const first = { operationId, claimId: randomUUID() }
  const second = { operationId, claimId: randomUUID() }
  const items = [{ productId: 'coffee', quantity: 1 }]
  const basket = { operationId, menuRevision: 0, service: 'Dine in' as const, items }
  return { first, second, basket, hold: { ...basket, label: 'Table 4' } }
}

async function reviewClaims(store: Awaited<ReturnType<typeof openStore>>, input: ReturnType<typeof orders>) {
  const { reviewRef } = await reviewed(store, input.basket)
  for (const target of [input.first, input.second, input.basket]) Object.assign(target, { reviewRef })
}

async function counter() {
  let current = start
  const store = await openStore(undefined, () => new Date(current))
  onTestFinished(store.close)
  await stockCoffee(store, 1)
  return { ...store, advance: (milliseconds: number) => { current += milliseconds } }
}

test('claim IDs only travel with payment requests', () => {
  const { first, basket, hold } = orders()
  expect(holdClaimSchema.parse(first)).toEqual(first)
  expect(holdClaimSchema.safeParse({ ...first, seconds: 900 }).success).toBe(false)
  expect(holdClaimSchema.safeParse({ ...first, operationId: '1' }).success).toBe(false)
  expect(checkoutSchema.safeParse({ ...basket, claimId: '1' }).success).toBe(false)
  expect(checkoutSchema.parse({ ...basket, ...first })).toEqual({ ...basket, ...first })
  expect(holdInputSchema.safeParse({ ...hold, ...first }).success).toBe(false)
})

test('racing cashiers cannot reserve, cancel or complete another window’s cash payment', async () => {
  const store = await counter()
  const { holds, checkout, today, advance } = store
  const { first, second, basket, hold } = orders()
  const saved = await holds.hold(hold)
  await reviewClaims(store, { basket, first, second, hold })
  const outcomes = await Promise.allSettled([holds.claim(first), holds.claim(second)])
  expect(outcomes.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(outcomes.find(result => result.status === 'rejected')?.reason).toMatchObject(conflict)
  const [owner, other] = outcomes[0].status === 'fulfilled' ? [first, second] : [second, first]
  expect(await holds.list()).toEqual([saved])
  await expect(holds.release(other)).rejects.toMatchObject(conflict)
  await expect(holds.discard(hold.operationId)).rejects.toMatchObject(conflict)
  await expect(checkout(basket)).rejects.toMatchObject(conflict)
  await expect(checkout({ ...basket, ...other })).rejects.toMatchObject(conflict)
  expect((await today()).count).toBe(0)
  const payment = { ...basket, ...owner }
  const paid = await checkout(payment)
  advance(claimSeconds * 1000)
  expect(await checkout(payment)).toEqual(paid)
  await expect(checkout({ ...basket, ...other })).rejects.toMatchObject(conflict)
  await expect(holds.claim(owner)).rejects.toMatchObject(conflict)
  expect((await today()).sales).toEqual([paid])
})

test('a retry returns whole seconds remaining without extending the reservation', async () => {
  const store = await counter()
  const { holds, checkout, advance } = store
  const { first, second, basket, hold } = orders()
  await holds.hold(hold)
  await reviewClaims(store, { basket, first, second, hold })
  expect(await holds.claim(first)).toEqual({ seconds: 120 })
  advance(90001)
  expect(await holds.claim(first)).toEqual({ seconds: 29 })
  advance(29998)
  expect(await holds.claim(first)).toEqual({ seconds: 0 })
  await expect(holds.claim(second)).rejects.toMatchObject(conflict)
  advance(1)
  await expect(checkout({ ...basket, ...first })).rejects.toMatchObject(conflict)
  await holds.claim(second)
  await expect(holds.release(first)).rejects.toMatchObject(conflict)
  await expect(holds.claim(first)).rejects.toMatchObject(conflict)
  await expect(checkout({ ...basket, ...second, menuRevision: 1 })).rejects.toMatchObject({ statusCode: 412 })
  await expect(holds.discard(basket.operationId)).rejects.toMatchObject(conflict)
  expect((await checkout({ ...basket, ...second })).total).toBe(12000)
})

test('release is repeatable and a cancelled reservation cannot pay or exclude another cashier', async () => {
  const store = await counter()
  const { holds, checkout, advance } = store
  const { first, second, basket, hold } = orders()
  await expect(holds.claim(first)).rejects.toMatchObject(conflict)
  await expect(payReviewed(store, { ...basket, ...first })).rejects.toMatchObject(conflict)
  await holds.hold(hold)
  await reviewClaims(store, { basket, first, second, hold })
  await holds.claim(first)
  expect(await holds.release(first)).toEqual({ released: true })
  expect(await holds.release(first)).toEqual({ released: true })
  await expect(checkout({ ...basket, ...first })).rejects.toMatchObject(conflict)
  await holds.claim(second)
  advance(claimSeconds * 1000)
  await holds.discard(hold.operationId)
  await expect(holds.claim(second)).rejects.toMatchObject(conflict)
  await expect(holds.release(second)).rejects.toMatchObject(conflict)
})

test('reservations survive a server restart and legacy checkout remains possible after expiration', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-lease-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const { first, second, basket, hold } = orders()
  const original = await openStore(dir, fixed)
  try {
    await stockCoffee(original, 1)
    await original.holds.hold(hold)
    await reviewClaims(original, { basket, first, second, hold })
    await original.holds.claim(first)
  } finally {
    await original.close()
  }
  let current = start
  const reopened = await openStore(dir, () => new Date(current))
  onTestFinished(reopened.close)
  await expect(reopened.holds.claim(second)).rejects.toMatchObject(conflict)
  await expect(reopened.checkout(basket)).rejects.toMatchObject(conflict)
  current += claimSeconds * 1000
  const paid = await reopened.checkout(basket)
  expect(await reopened.checkout(basket)).toEqual(paid)
}, 30000)

test('a legacy held order is preserved when adding the reservation fields', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-legacy-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const { first, basket, hold } = orders()
  const held = { ...hold, createdAt: fixed().toISOString() }
  const client = new PGlite(dir)
  try {
    await client.exec(`CREATE TABLE counter_holds (
      operation_id text PRIMARY KEY, sequence serial NOT NULL, fingerprint text NOT NULL,
      state text NOT NULL, active_label text UNIQUE, held jsonb
    )`)
    await client.query(`INSERT INTO counter_holds(operation_id, fingerprint, state, active_label, held)
      VALUES ($1, 'legacy', 'active', 'table 4', $2)`, [hold.operationId, JSON.stringify(held)])
  } finally {
    await client.close()
  }
  const upgraded = await openStore(dir, fixed)
  onTestFinished(upgraded.close)
  expect(await upgraded.holds.list()).toEqual([held])
  await stockCoffee(upgraded, 1)
  const payment = await reviewed(upgraded, basket)
  await upgraded.holds.claim({ ...first, reviewRef: payment.reviewRef })
  expect((await upgraded.checkout({ ...payment, ...first })).total).toBe(12000)
}, 30000)
