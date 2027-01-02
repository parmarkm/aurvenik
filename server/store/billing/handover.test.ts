import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { advanceBooking } from '../../../tests/advanceFixture'
import { billingOwner } from '../../../tests/billingFixture'
import { buildSignedInApp } from '../../../tests/fixture-app'
import { configure, pickupFixture } from '../../../tests/pickupFixture'
import { cashier } from '../../../tests/posSetup'
import { fundedBooking } from '../../../tests/refundFixture'
import { buildApp } from '../../app'

type Team = Awaited<ReturnType<typeof pickupFixture>>
const buyerData = /Practice Buyer|Example Road|411001|DPDP-1|address|consent/i
const pickup = (reference: number) => ({ kind: 'pickup' as const, reference })
const confirm = (reference: number, proof: string) => ({ id: randomUUID(), reference, proof, confirmed: true as const })

async function balances({ store, read }: Team) {
  return {
    sales: await store.today(), stock: await store.stock.read(), materials: (await store.inventory.read()).balances,
    books: await store.books.books(), billing: await read(),
    today: (await store.closing.view(false)).preview, yesterday: (await store.closing.view(true)).preview,
  }
}

async function blocked({ service }: Team, reference: number, state: string) {
  const status = await service.lookup(pickup(reference), cashier)
  expect(status).toMatchObject({ state, handover: false })
  expect(status.handoverProof).toBeUndefined()
  await expect(service.handover!(confirm(reference, '0'.repeat(64)), cashier)).rejects.toMatchObject({ statusCode: 409 })
}

test('OB-02E E1 · open, cancelled and credit bookings cannot be collected', async () => {
  const team = await pickupFixture()
  const first = await advanceBooking(team, 'cash', false)
  await blocked(team, first.revision, 'open')
  await team.save({ kind: 'cancel', original: first.id, reason: 'Plans changed' })
  await blocked(team, first.revision, 'cancelled')
  const credit = await advanceBooking(team, 'credit', false)
  await team.save({ kind: 'fulfil', original: credit.id })
  await blocked(team, credit.revision, 'fulfilled')
  expect((await team.store.activity.read({ search: 'Pre-order handover' })).events).toEqual([])
})

test('OB-02E E1 · pickup-only operator records a ₹500 sale after ₹200 advance and ₹300 settlement', async () => {
  const team = await pickupFixture(['advance', 'fulfil'])
  const { store, service, draftPickup, prepare } = team
  const { booking: { revision: reference } } = await fundedBooking(team)
  await configure(store, p => { p.grants.admin = ['pickup'] })
  team.advance(1)
  await service.save(await prepare(await draftPickup({ kind: 'fulfil', reference })), cashier)
  const before = await balances(team)
  expect(before.sales).toMatchObject({ count: 1, total: 50000, sales: [{ advance: 20000 }] })
  expect(before.today).toMatchObject({ orders: 1, cash: 30000 })
  expect(before.yesterday).toMatchObject({ orders: 0, cash: 20000, advanceCollected: 20000 })
  const review = await service.lookup(pickup(reference), billingOwner)
  expect(review).toMatchObject({ handover: true, receipt: 1, items: [{ name: 'Cappuccino', quantity: 5 }] })
  const input = confirm(reference, review.handoverProof!)
  await expect(service.handover!(input, cashier)).rejects.toMatchObject({ statusCode: 403 })
  const result = await service.handover!(input, billingOwner)
  expect(result).toMatchObject({ state: 'fulfilled', handover: false, handedOverAt: '2026-12-22T09:30:00.000Z' })
  expect(result.handoverProof).toBeUndefined()
  expect(await service.lookup(pickup(reference), billingOwner)).toEqual(result)
  const { events } = await store.activity.read({ search: input.id })
  expect(events).toMatchObject([{ action: 'Pre-order handover', actor: billingOwner.username, at: result.handedOverAt }])
  expect(JSON.stringify([review, result, events])).not.toMatch(buyerData)
  expect(await balances(team)).toEqual(before)
})

async function issued() {
  const team = await pickupFixture()
  const booking = await advanceBooking(team, 'cash', false)
  const bill = await team.save({ kind: 'fulfil', original: booking.id })
  const check = pickup(booking.revision)
  const row = await team.service.lookup(check, cashier)
  return { ...team, bill, check, input: confirm(check.reference, row.handoverProof!) }
}

test('OB-02E E2 · proof is scoped to operator, policy, account revision and outstanding handover', async () => {
  const { store, service, input, check, bill, save } = await issued()
  const submit = (proof: string) => service.handover!({ ...input, proof }, cashier)
  const conflict = { statusCode: 409 }
  await expect(service.handover!(input, billingOwner)).rejects.toMatchObject(conflict)
  await expect(submit('a'.repeat(64))).rejects.toMatchObject(conflict)
  await configure(store, p => { p.pin = true })
  await expect(submit(input.proof)).rejects.toMatchObject(conflict)
  const changed = await service.lookup(check, cashier)
  const { revision } = await store.directory.read()
  await store.directory.save({ operationId: randomUUID(), revision, ...cashier, active: true, password: randomUUID() },
    billingOwner.username)
  await expect(submit(changed.handoverProof!)).rejects.toMatchObject(conflict)
  const fresh = await service.lookup(check, cashier)
  await save({ kind: 'credit', original: bill.id, line: 1, amount: 1000, reason: 'Price correction' })
  await expect(submit(fresh.handoverProof!)).rejects.toMatchObject(conflict)
  const adjusted = await service.lookup(check, cashier)
  expect(adjusted).toMatchObject({ handover: false, adjusted: true })
  expect(adjusted.handoverProof).toBeUndefined()
  expect((await store.activity.read({ search: input.id })).events).toEqual([])
})

test('OB-02E E2 · the API requires a session, explicit confirmation, current grant and exact proof', async () => {
  const { store, check } = await issued()
  const guest = buildApp(store)
  const app = buildSignedInApp(store)
  onTestFinished(async () => { await guest.close(); await app.close() })
  const url = '/api/pickups/handover'
  const submit = (payload: object) => app.inject({ method: 'PUT', url, payload })
  const lookup = () => app.inject({ method: 'POST', url: '/api/pickups/lookup', payload: check })
  const review = await lookup()
  expect(review.statusCode).toBe(200)
  const input = confirm(check.reference, review.json().handoverProof)
  expect((await guest.inject({ method: 'PUT', url, payload: input })).statusCode).toBe(401)
  for (const extra of [{ confirmed: false }, { confirmed: undefined }, { actor: cashier.username }, { reference: 0 }]) {
    expect((await submit({ ...input, ...extra })).statusCode).toBe(400)
  }
  expect((await submit({ ...input, proof: '0'.repeat(64) })).statusCode).toBe(409)
  const result = await submit(input)
  expect(result.statusCode).toBe(200)
  expect(result.headers['cache-control']).toBe('no-store')
  expect(result.json()).toMatchObject({ reference: input.reference, handover: false, handedOverAt: expect.any(String) })
  expect(review.body + result.body).not.toMatch(buyerData)
  await configure(store, p => { p.grants.admin = ['fulfil'] })
  expect((await lookup()).statusCode).toBe(403)
  expect((await submit(input)).statusCode).toBe(403)
})

test('OB-02E E2 · an older pickup adapter retains lookup without exposing a handover write', async () => {
  const { store, check, input } = await issued()
  const pickups = { ...store.pickups, handover: undefined }
  const app = buildSignedInApp({ ...store, pickups })
  onTestFinished(() => app.close())
  const lookup = await app.inject({ method: 'POST', url: '/api/pickups/lookup', payload: check })
  expect(lookup.statusCode).toBe(200)
  expect(lookup.json()).toMatchObject({ reference: input.reference, state: 'fulfilled' })
  expect(app.hasRoute({ method: 'PUT', url: '/api/pickups/handover' })).toBe(false)
})
