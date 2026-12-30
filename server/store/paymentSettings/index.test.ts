import { payReviewed, reviewed, stockCoffee } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { PaymentPolicy } from '../../../shared/paymentSettings'
import { billingOwner as owner } from '../../../tests/billingFixture'
import { cashier, order } from '../../../tests/posSetup'
import { openStore } from '../index'

const clock = () => new Date('2026-12-21T09:30:00.000Z')

async function counter() {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const initial = await store.paymentSettings.read(owner)
  const save = (policy: PaymentPolicy) => store.paymentSettings.save({
    id: randomUUID(), scope: initial.scope, revision: initial.revision, policy,
  }, owner)
  return { store, initial, save }
}

test('PAY-05A/C · versioned policy has one audit entry, protected test results and exact retry', async () => {
  const { store, initial } = await counter()
  const service = store.paymentSettings
  const policy = { ...initial.policy, gateway: 'simulated', demandDraft: true } as const
  const command = { id: randomUUID(), scope: initial.scope, revision: initial.revision, policy }
  await expect(service.read(cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(service.save(command, cashier)).rejects.toMatchObject({ statusCode: 403 })
  await expect(service.simulate({ method: 'upi', outcome: 'confirmed' }, owner)).rejects.toMatchObject({ statusCode: 400 })
  const [first, retry] = await Promise.all([service.save(command, owner), service.save(command, owner)])
  expect(retry).toEqual(first)
  await expect(service.save({ ...command, id: randomUUID() }, owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(service.simulate({ method: 'upi', outcome: 'confirmed' }, cashier)).rejects.toMatchObject({ statusCode: 403 })
  expect(await service.counter()).toEqual({ dineIn: policy.dineIn, takeaway: policy.takeaway })
  expect((await store.activity.read({ search: 'Payment settings' })).events).toHaveLength(1)
  for (const outcome of ['pending', 'confirmed', 'failed'] as const) {
    expect(await service.simulate({ method: 'upi', outcome }, owner)).toEqual({
      practice: true, amount: 100, method: 'upi', statuses: outcome === 'pending' ? ['pending'] : ['pending', outcome],
    })
  }
  expect(await store.today()).toMatchObject({ count: 0, total: 0 })
  expect((await store.books.books()).entries).toEqual([])
}, 60_000)

test('PAY-05B · gate channel and split, retain the old receipt after the method is disabled', async () => {
  const { store, initial, save } = await counter()
  await stockCoffee(store, 3)
  const paid = await reviewed(store, { ...order('coffee'), tender: { card: 12000 } }, cashier.username)
  const original = await store.checkout(paid, cashier.username)
  await save({
    ...initial.policy,
    takeaway: { default: 'upi', enabled: ['cash', 'upi'], split: ['upi'] },
  })
  expect(await store.checkout(paid, cashier.username)).toEqual(original)
  expect(await store.paymentSettings.counter()).toMatchObject({ takeaway: { default: 'upi' } })
  await expect(payReviewed(store, { ...order('coffee'), tender: { card: 12000 } }, cashier.username)).rejects.toThrow('unavailable')
  await expect(payReviewed(store, { ...order('coffee'), tender: { cash: 10000, upi: 2000 } }, cashier.username)).rejects.toThrow('split')
  const eligible = await payReviewed(store, { ...order('coffee'), tender: { upi: 12000 } }, cashier.username)
  expect(eligible.tender).toMatchObject({ upi: 12000 })
  await payReviewed(store, { ...order('coffee'), service: 'Dine in' }, cashier.username)
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 12000, tenders: { upi: 12000, card: 12000 } })
}, 60_000)
