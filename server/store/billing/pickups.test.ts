import { expect, test } from 'vitest'
import { randomUUID } from 'node:crypto'
import { configure, pickupFixture } from '../../../tests/pickupFixture'
import { cashier } from '../../../tests/posSetup'
import { billingOwner } from '../../../tests/billingFixture'

const completion = { address: 'Practice Lane', pin: '411001', consent: 'DPDP-1' as const }
const denied = { statusCode: 403 }

test('OB-02D-01/03/05 · reserve once, recover a masked result and recheck grants', async () => {
  const { store, service, book, prepare } = await pickupFixture()
  const input = await book()
  const before = await store.stock.read()
  const approval = await prepare(input)
  expect(await store.stock.read()).toEqual(before)
  const [first, retry] = await Promise.all([service.save(approval, cashier), service.save(approval, cashier)])
  expect(first).toEqual(retry)
  expect(first.state).toBe('open')
  expect((await store.stock.read()).bread.outlet).toBe(before.bread.outlet - 2)
  expect((await store.today()).count).toBe(0)
  const recovery = { kind: 'recover' as const, id: input.id }
  expect(await service.lookup(recovery, cashier)).toEqual(first)
  expect(JSON.stringify(first)).not.toContain('Practice buyer')
  await expect(service.save({ ...approval, proof: 'a'.repeat(64) }, cashier)).rejects.toMatchObject({ statusCode: 409 })
  await expect(service.lookup(recovery, billingOwner)).rejects.toMatchObject({ statusCode: 409 })
  const second = await prepare(await book())
  await configure(store, p => { p.grants.cashier = ['pickup'] })
  await expect(service.save(second, cashier)).rejects.toMatchObject(denied)
  await expect(service.lookup(recovery, cashier)).rejects.toMatchObject(denied)
  await expect(store.billing.read(cashier)).rejects.toMatchObject(denied)
})

test('OB-02D-04/07 · dated batch availability, contention, cancellation and release', async () => {
  const { store, service, book, draftPickup, prepare } = await pickupFixture()
  const before = (await store.stock.read()).bread.outlet
  const input = await book()
  if (input.change.kind !== 'book') throw Error('Missing example')
  const fields = input.change
  for (const extra of [{ readyAt: '2026-12-30T00:00:00.000Z' }, { readyAt: '2026-12-21T09:30:00.000Z' },
    { items: [...fields.items, { productId: 'coffee', quantity: 1 }] }, { items: [...fields.items, ...fields.items] },
    { discount: 1 }, { buyer: { ...fields.buyer, pin: 'wrong' } }]) {
    await expect(prepare({ ...input, change: { ...fields, ...extra } })).rejects.toThrow()
  }
  await expect(prepare({ ...input, outletId: randomUUID() })).rejects.toMatchObject(denied)
  const orders = await Promise.all([prepare(await book(before)), prepare(await book(before))])
  const results = await Promise.allSettled(orders.map(row => service.save(row, cashier)))
  expect(results.map(row => row.status).sort()).toEqual(['fulfilled', 'rejected'])
  const winner = results.find(row => row.status === 'fulfilled')!
  const reference = winner.value.reference
  expect((await store.stock.read()).bread.outlet).toBe(0)
  const cancel = await prepare(await draftPickup({ kind: 'cancel', reference, reason: 'Withdrawn' }))
  await service.save(cancel, cashier)
  expect((await service.save(cancel, cashier)).state).toBe('cancelled')
  expect((await store.stock.read()).bread.outlet).toBe(before)
  await expect(prepare(await draftPickup({ kind: 'fulfil', reference, completion }))).rejects.toThrow()
})

test('OB-02D-06 · private completion and one issue before a separately authorized pickup', async () => {
  const { store, service, book, prepare, draftPickup } = await pickupFixture()
  const { reference } = await service.save(await prepare(await book()), cashier)
  const pickup = { kind: 'pickup' as const, reference }
  expect(await service.lookup(pickup, cashier)).toMatchObject({ handover: false })
  await expect(prepare(await draftPickup({ kind: 'fulfil', reference }))).rejects.toThrow(/privately/)
  const approval = await prepare(await draftPickup({ kind: 'fulfil', reference, completion }))
  expect((await service.save(approval, cashier)).state).toBe('fulfilled')
  await service.save(approval, cashier)
  expect((await store.today()).count).toBe(1)
  expect(await service.lookup(pickup, cashier)).toMatchObject({ handover: true })
  await configure(store, p => { p.grants.cashier = ['fulfil'] })
  await expect(service.lookup(pickup, cashier)).rejects.toMatchObject(denied)
})
