import { expect, test } from 'vitest'
import { configure, pickupFixture } from '../../../tests/pickupFixture'
import { approvalFor, fundedBooking, payoutFor } from '../../../tests/refundFixture'
import { cashier } from '../../../tests/posSetup'
import { billingOwner } from '../../../tests/billingFixture'

const denied = { statusCode: 403 }
test('OB-02D-06 · ₹200 at booking, ₹300 on fulfilment, different pickup operator', async () => {
  const team = await pickupFixture(['advance', 'fulfil'])
  const { store, service, draftPickup, prepare } = team
  const { booking } = await fundedBooking(team)
  const reference = booking.revision
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 20000, orders: 0, advanceCollected: 20000 })
  team.advance(1)
  const input = await draftPickup({ kind: 'fulfil', reference })
  const first = await prepare(input)
  await configure(store, p => { p.grants.admin = ['pickup'] })
  await expect(service.save(first, cashier)).rejects.toMatchObject({ statusCode: 409 })
  await expect(team.proposal({ kind: 'fulfil', original: booking.id })).rejects.toMatchObject(denied)
  const check = { kind: 'pickup' as const, reference }
  await expect(service.lookup(check, cashier)).rejects.toMatchObject(denied)
  const next = await draftPickup(input.change)
  expect(await service.review(next, cashier)).toMatchObject({ advance: 20000, total: 50000 })
  const issue = await prepare(next)
  await service.save(issue, cashier)
  await service.save(issue, cashier)
  expect(await service.lookup(check, billingOwner)).toMatchObject({ handover: true })
  expect((await store.closing.view(false)).preview).toMatchObject({ cash: 30000, orders: 1 })
  expect((await store.closing.view(true)).preview).toMatchObject({ cash: 20000, orders: 0 })
  expect(await store.today()).toMatchObject({ count: 1, total: 50000 })
})

test('OB-02D-07 · grants for advance, cancellation, approval and payout are independent', async () => {
  const team = await pickupFixture(['advance', 'cancel'])
  const { store, service, draftPickup, prepare } = team
  const { booking, receipt } = await fundedBooking(team)
  await service.save(await prepare(await draftPickup({ kind: 'cancel', reference: booking.revision, reason: 'Changed plans' })), cashier)
  await expect(store.refunds.read(cashier)).rejects.toMatchObject(denied)
  const { revision, directoryRevision } = await configure(store, p => { p.grants.cashier = ['approve'] })
  await expect(store.advances.read(cashier)).rejects.toMatchObject(denied)
  expect((await store.refunds.read(cashier))[0].original.amount).toBe(20000)
  const approve = { ...approvalFor(receipt.id), policyRevision: revision, directoryRevision }
  const approval = await store.refunds.save(approve, cashier)
  const record = { ...payoutFor(receipt.id, approval.id), policyRevision: revision, directoryRevision }
  await expect(store.refunds.save(record, cashier)).rejects.toMatchObject(denied)
  const latest = await configure(store, p => { p.grants.cashier = ['record'] })
  await expect(store.refunds.save(approve, cashier)).rejects.toMatchObject(denied)
  await expect(store.refunds.save(record, cashier)).rejects.toMatchObject({ statusCode: 409 })
  const payout = { ...record, policyRevision: latest.revision }
  const first = await store.refunds.save(payout, cashier)
  expect(await store.refunds.save(payout, cashier)).toEqual(first)
  expect((await store.refunds.read(cashier))[0].payout?.amount).toBe(20000)
  expect((await store.today()).count).toBe(0)
})

test('OB-02D-05/07 · cancelling and billing compete for a single decision', async () => {
  const { service, draftPickup, book, prepare } = await pickupFixture()
  const { reference } = await service.save(await prepare(await book()), cashier)
  const completion = { address: 'Practice Lane', pin: '411001', consent: 'DPDP-1' as const }
  const commands = await Promise.all([
    prepare(await draftPickup({ kind: 'fulfil', reference, completion })),
    prepare(await draftPickup({ kind: 'cancel', reference, reason: 'Cancel' })),
  ])
  const results = await Promise.allSettled(commands.map(input => service.save(input, cashier)))
  expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
})
