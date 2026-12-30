import { reviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { CancelHold } from '../../shared/holds'
import { kitchenClock, kitchenOrder, mapCounter, operator } from '../../tests/hold-cancellation-fixture'
import { asOperator, withSessionCheck } from '../operator'
import { openStore } from './index'

const conflict = { statusCode: 409 }
const forbidden = { statusCode: 403 }
const badRequest = { statusCode: 400 }

async function practice() {
  const store = await openStore(undefined, kitchenClock)
  onTestFinished(store.close)
  const cafe = await mapCounter(store)
  return { ...store, cafe }
}

async function verifyAudit(
  activity: Awaited<ReturnType<typeof practice>>['activity'], orderId: string, reference: string, number: number, revision: number, outlet: string,
) {
  const { events } = await activity.read({ search: reference })
  expect(events).toMatchObject([{ actor: operator, outlet: 'CAF', action: 'Held order discarded',
    details: 'Cancel KOT ' + number + ' · Revision ' + revision + ' · CAF',
    links: [orderId, reference, outlet] }])
}

test('OB-02B-01/04 original and amended notices are redacted, immutable and independent of reused labels', async () => {
  const { holds, activity, cafe } = await practice()
  for (const revision of [0, 1]) {
    const { hold, orderId, cancel, amendment } = kitchenOrder()
    await holds.hold(hold)
    if (revision) await holds.amend(amendment, operator)
    const ticket = await holds.ticket(orderId)
    const review = await holds.reviewCancellation(orderId, operator)
    expect(review).toEqual({ ticket, revision, outlet: 'CAF', reservedUnits: 0 })
    expect((review.ticket.amendments?.at(-1) ?? ticket).lines).toEqual([{ name: 'Cappuccino', quantity: 2 - revision }])
    const command = cancel(revision)
    const send = () => holds.cancelHeldOrder(command, operator)
    const notice = { operationId: command.operationId, number: ticket.number, outlet: 'CAF', revision, createdAt: kitchenClock().toISOString() }
    expect(await Promise.all([send(), send()])).toEqual([notice, notice])
    expect(await holds.readCancellation(String(ticket.number).padStart(4, '0'), operator)).toEqual(notice)
    expect(await holds.readCancellation(command.operationId, operator)).toEqual(notice)
    expect(await holds.list()).toEqual([])
    await expect(holds.ticket(orderId)).rejects.toMatchObject(conflict)
    await expect(holds.amend(amendment, operator)).rejects.toMatchObject(conflict)
    await expect(holds.reviewCancellation(orderId, operator)).rejects.toMatchObject(conflict)
    await expect(holds.cancelHeldOrder(cancel(revision), operator)).rejects.toMatchObject(conflict)
    await expect(holds.cancelHeldOrder({ ...command, expectedRevision: revision + 1 }, operator)).rejects.toMatchObject(conflict)
    await verifyAudit(activity, orderId, command.operationId, ticket.number, revision, cafe.id)
  }
})

async function setupRoles(directory: Awaited<ReturnType<typeof practice>>['directory']) {
  for (const [index, role] of (['chef', 'cashier'] as const).entries()) {
    await directory.save({ revision: index + 1, operationId: randomUUID(), username: role, role, active: true, password: randomUUID() }, operator)
  }
}

async function checkActor(
  holds: Awaited<ReturnType<typeof practice>>['holds'], command: CancelHold,
) {
  await expect(holds.reviewCancellation(command.orderId, 'chef')).rejects.toMatchObject(forbidden)
  await expect(holds.cancelHeldOrder(command, 'chef')).rejects.toMatchObject(forbidden)
  const forged = new Promise((resolve, reject) => {
    asOperator('cashier', () => { void holds.cancelHeldOrder(command, operator).then(resolve, reject) })
  })
  await expect(forged).rejects.toMatchObject(forbidden)
}

test('OB-02B-03 no role escalation, session reuse, stale review, payment conflict or cancellation ID substitution', async () => {
  const store = await practice()
  const { directory, holds } = store
  await setupRoles(directory)
  const { orderId, hold, cancel, amendment } = kitchenOrder()
  const command = cancel()
  const claim = { operationId: orderId, claimId: randomUUID() }
  await holds.hold(hold)
  await checkActor(holds, command)
  await stockCoffee(store, 2)
  const { reviewRef } = await reviewed(store, hold, operator)
  await holds.claim({ ...claim, reviewRef }, operator)
  await expect(holds.reviewCancellation(orderId, operator)).rejects.toMatchObject(conflict)
  await expect(holds.cancelHeldOrder(command, operator)).rejects.toMatchObject(conflict)
  await holds.release(claim)
  const [amended, stale] = await Promise.allSettled([holds.amend(amendment, operator), holds.cancelHeldOrder(command, operator)])
  expect(amended.status).toBe('fulfilled')
  expect(stale).toMatchObject({ status: 'rejected', reason: conflict })
  const correct = cancel(1)
  const saved = await holds.cancelHeldOrder(correct, operator)
  await expect(holds.cancelHeldOrder(correct, 'cashier')).rejects.toMatchObject(conflict)
  await expect(holds.readCancellation(saved.operationId, 'chef')).rejects.toMatchObject(forbidden)
  expect(await holds.readCancellation(saved.operationId, 'cashier')).toEqual(saved)
  const replacement = await holds.hold(kitchenOrder().hold)
  await expect(holds.cancelHeldOrder({ ...correct, orderId: replacement.operationId }, operator)).rejects.toMatchObject(conflict)
  expect(await holds.cancelHeldOrder(correct, operator)).toEqual(saved)
  expect(await holds.list()).toEqual([replacement])
})

test('OB-02B-03 a paid order cannot be cancelled, and cancellation first prevents payment', async () => {
  const store = await practice()
  const { holds, checkout, today } = store
  await stockCoffee(store, 4)
  for (const paymentFirst of [true, false]) {
    const { hold, basket, cancel } = kitchenOrder()
    await holds.hold(hold)
    const command = cancel()
    const input = await reviewed(store, basket, operator)
    const pay = () => checkout(input, operator)
    const stop = () => holds.cancelHeldOrder(command, operator)
    const outcomes = await Promise.allSettled(paymentFirst ? [pay(), stop()] : [stop(), pay()])
    expect(outcomes).toMatchObject([{ status: 'fulfilled' }, { status: 'rejected', reason: conflict }])
    if (paymentFirst) await expect(holds.readCancellation(command.operationId, operator)).rejects.toMatchObject(conflict)
    else expect(await holds.readCancellation(command.operationId, operator)).toMatchObject({ revision: 0 })
  }
  expect(await holds.list()).toEqual([])
  expect((await today()).count).toBe(1)
})

test('OB-02B-03/06 unmapped holds cannot gain an invented outlet or cross a mapping change', async () => {
  const store = await openStore(undefined, kitchenClock)
  onTestFinished(store.close)
  const { holds } = store
  const { hold, cancel, orderId } = kitchenOrder()
  await holds.hold(hold)
  await expect(holds.reviewCancellation(orderId, operator)).rejects.toMatchObject(conflict)
  await expect(holds.cancelHeldOrder(cancel(), operator)).rejects.toMatchObject(conflict)
  await expect(holds.cancelHeldOrder({ ...cancel(), expectedRevision: -1 }, operator)).rejects.toMatchObject(badRequest)
  await mapCounter(store)
  await expect(holds.reviewCancellation(orderId, operator)).rejects.toMatchObject(forbidden)
  await expect(holds.cancelHeldOrder(cancel(), operator)).rejects.toMatchObject(forbidden)
  const revoked = new Promise((resolve, reject) => {
    withSessionCheck(() => false, () => { void holds.readCancellation('1', operator).then(resolve, reject) })
  })
  await expect(revoked).rejects.toMatchObject(forbidden)
  expect(await holds.list()).toMatchObject([hold])
})

test('OB-02B-03 revoking the original cashier blocks matching retry, reprint and legacy discard', async () => {
  const { holds, directory } = await practice()
  await setupRoles(directory)
  const { hold, cancel, orderId } = kitchenOrder()
  const command = cancel()
  await holds.hold(hold)
  const saved = await holds.cancelHeldOrder(command, 'cashier')
  await directory.save({ operationId: randomUUID(), revision: 3, username: 'cashier', role: 'cashier', active: false }, operator)
  await expect(holds.cancelHeldOrder(command, 'cashier')).rejects.toMatchObject(forbidden)
  await expect(holds.readCancellation(command.operationId, 'cashier')).rejects.toMatchObject(forbidden)
  const retry = new Promise((resolve, reject) => {
    asOperator('cashier', () => { void holds.discard(orderId).then(resolve, reject) })
  })
  await expect(retry).rejects.toMatchObject(forbidden)
  expect(await holds.readCancellation(command.operationId, operator)).toEqual(saved)
})
