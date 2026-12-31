import { randomUUID } from 'node:crypto'
import { mkdtemp, rm, cp } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, onTestFinished, test } from 'vitest'
import { configure, pickupFixture } from '../../../tests/pickupFixture'
import { cashier, order } from '../../../tests/posSetup'
import { billingClock, billingOwner } from '../../../tests/billingFixture'
import { fundedBooking } from '../../../tests/refundFixture'
import { withSessionCheck } from '../../operator'
import { openStore } from '../index'
import { readyDay } from './allocation'

test('OB-02D-01/05 · three in stock, two reserved, one free. Final session loss rolls back stock and audit', async () => {
  const { store, service, book, pay, prepare, read } = await pickupFixture()
  const sale = order('bread')
  sale.items[0].quantity = 9
  await pay(sale)
  expect((await store.stock.read()).bread.outlet).toBe(3)
  const baseline = await read()
  const totals = await store.today()
  const ledger = await store.books.books()
  const request = await prepare(await book(2))
  let checks = 0
  const pending = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks < 3, () => { service.save(request, cashier).then(resolve, reject) })
  })
  await expect(pending).rejects.toMatchObject({ statusCode: 403 })
  expect(checks).toBe(3)
  expect(await read()).toEqual(baseline)
  expect((await store.stock.read()).bread.outlet).toBe(3)
  expect((await store.activity.read({ search: request.id })).events).toEqual([])
  const result = await service.save(request, cashier)
  expect((await read()).revision).toBe(result.reference)
  expect((await store.stock.read()).bread.outlet).toBe(1)
  expect((await store.closing.view(false)).preview.stock).toContainEqual(expect.objectContaining({ reserved: 2, outlet: 3 }))
  expect(await store.today()).toEqual(totals)
  expect(await store.books.books()).toEqual(ledger)
  const log = (await store.activity.read({ search: request.id })).events
  expect(log.some(e => e.actor === cashier.username && e.action === 'Sales billing')).toBe(true)
  expect(JSON.stringify(log)).not.toContain('Practice buyer')
  const other = await prepare(await book(1))
  const results = await Promise.allSettled([service.save(other, cashier), pay(order('bread'))])
  expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
})

test('OB-02D-02/05/08 · grant reversal, restart from a closed copy, exact recovery and changed actors', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurvenik-resume-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const source = join(root, 'source'), copy = join(root, 'restore')
  const { store, service, book, prepare } = await pickupFixture(['book'], source)
  const input = await prepare(await book())
  const recovery = { kind: 'recover' as const, id: input.id }
  const saved = await service.save(input, cashier)
  await store.close()
  await cp(source, copy, { recursive: true })
  const next = await openStore(copy, billingClock, true)
  try {
    expect(await next.pickups.lookup(recovery, cashier)).toEqual(saved)
    expect(await next.pickups.save(input, cashier)).toEqual(saved)
    await configure(next, p => { p.grants.cashier = []; p.grants.admin = ['book'] })
    await expect(next.pickups.lookup(recovery, cashier)).rejects.toMatchObject({ statusCode: 403 })
    await expect(next.pickups.save(input, billingOwner)).rejects.toMatchObject({ statusCode: 409 })
    await configure(next, p => { p.grants.cashier = ['book']; p.grants.admin = [] })
    expect(await next.pickups.lookup(recovery, cashier)).toEqual(saved)
    const { revision } = await next.directory.read()
    await next.directory.save({ operationId: randomUUID(), revision, ...cashier, active: false }, billingOwner.username)
    await expect(next.pickups.lookup(recovery, cashier)).rejects.toMatchObject({ statusCode: 403 })
  } finally { await next.close() }
}, 60_000)

test('OB-02D-03/04/05 · IST date, invalid requests, actor edits, POS pause and day change', async () => {
  expect(readyDay('2026-12-21T18:29:59Z')).toBe('2026-12-21')
  expect(readyDay('2026-12-21T18:30:00Z')).toBe('2026-12-22')
  const { service, prepare, book, approve, advance } = await pickupFixture()
  const request = await prepare(await book())
  if (request.change.kind !== 'book') throw Error('Expected booking')
  for (const quantity of [0, 1.5, 100]) await expect(prepare(await book(quantity))).rejects.toThrow()
  const { change, proof, ...rest } = request
  for (const extra of [{ actor: 'other' }, { channel: 'delivery' }, { buyer: { ...change.buyer, consent: 'old' } }]) {
    await expect(prepare({ ...rest, change: Object.assign({}, change, extra) })).rejects.toMatchObject({ statusCode: 400 })
  }
  const buyer = { ...change.buyer, name: 'Changed' }
  await expect(service.save({ ...rest, proof, change: { ...change, buyer } }, cashier)).rejects.toMatchObject({ statusCode: 409 })
  await approve(null)
  await expect(service.save(request, cashier)).rejects.toThrow()
  await approve()
  const fresh = await prepare(await book())
  advance(1)
  await expect(service.save(fresh, cashier)).rejects.toMatchObject({ statusCode: 409 })
})

test('OB-02D-06 · an advance above a repriced bill stops delegated issue', async () => {
  const team = await pickupFixture(['advance', 'fulfil'])
  const { booking } = await fundedBooking(team)
  const { store, prepare, draftPickup } = team
  const menu = await store.menu.read()
  const coffee = menu.products.find(p => p.id === 'coffee')!
  await store.menu.save({ operationId: randomUUID(), revision: menu.revision, product: { ...coffee, price: 5000 } })
  await expect(prepare(await draftPickup({ kind: 'fulfil', reference: booking.revision }))).rejects.toThrow(/advance exceeds/)
  expect((await store.today()).count).toBe(0)
})
