import { approveRecipe, payReviewed } from './cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished } from 'vitest'
import { bindActivityClock } from '../server/store/activity/context'
import { readCounterReceipts, readPaidSale } from '../server/store/checkout'
import { customerStore } from '../server/store/customers'
import { openStore } from '../server/store'
import { preparePracticeStock } from '../server/store/practiceStock'
import { customerClock, customerInput, customerOwner, setupCustomers } from './customerFixture'

export const actor = customerOwner.username
export const now = customerClock()
export const coffee = { productId: 'coffee', quantity: 1 }
export const service = 'Takeaway' as const
const visitor = customerInput()

export async function fixture(linked = false) {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-billing-checkout-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const store = await openStore(dir, customerClock, true)
  try {
    await preparePracticeStock(store)
    await approveRecipe(store, 'coffee')
    if (linked) {
      await setupCustomers(store)
      const { id, revision } = await store.customers.save(visitor, customerOwner)
      const cart = { service, items: [coffee] }
      await payReviewed(store, { ...cart, operationId: randomUUID() }, actor)
      await payReviewed(store, { ...cart, operationId: randomUUID(), customer: { id, revision }, linkConsent: 'DPDP-1' }, actor)
    }
  } finally { await store.close() }
  const client = new PGlite(dir)
  onTestFinished(() => client.close())
  const db = drizzle(client)
  bindActivityClock(db, customerClock)
  return db
}

export async function preservedHistory(db: Awaited<ReturnType<typeof fixture>>) {
  const customers = customerStore(db, customerClock)
  const history = () => customers.lookup({ phone: visitor.profile.phone, consent: true }, customerOwner)
  const before = await history()
  expect(before.orders).toMatchObject([{ number: 2, total: 12000 }])
  expect(await readPaidSale(db, 1)).toMatchObject({ total: 12000 })
  const linked = await readPaidSale(db, 2)
  expect(linked).toMatchObject({ number: 2, total: 12000, service })
  for (const field of [visitor.id, visitor.profile.phone, visitor.profile.name, 'consent', 'customer']) {
    expect(JSON.stringify(linked)).not.toContain(field)
  }
  const summary = { createdAt: now.toISOString(), total: 12000 }
  expect(await readCounterReceipts(db, '2026-12-21')).toEqual([{ number: 2, ...summary }, { number: 1, ...summary }])
  return async () => expect(await history()).toEqual(before)
}
