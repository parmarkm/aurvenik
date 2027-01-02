import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { payReviewed, reviewed, stockLatte } from '../../../tests/cleared-sale'
import { kitchenClock, kitchenOrder, operator } from '../../../tests/hold-cancellation-fixture'
import { approval, conflict, owner, practice, type Practice } from '../../../tests/kitchen-progress-fixture'

async function balances({ store }: Practice) {
  return {
    sales: await store.today(), books: await store.books.books(), billing: await store.billing.read(owner),
    stock: await store.stock.read(), inventory: await store.inventory.read(), batches: await store.batches.read(),
    drawer: (await store.closing.view(false)).preview,
  }
}

async function unpaid(team: Practice) {
  const { confirm, read, kitchen, order, holds } = team
  const original = await holds.ticket(order.orderId)
  await holds.hold(order.hold, operator)
  const saved = await read()
  expect(saved).toMatchObject({ number: 1, stage: 'received', revision: 0, service: 'Dine in', paid: false, lines: original.lines })
  const queue = await kitchen.queue(owner)
  expect(queue).toMatchObject([{ number: 1, stage: 'received', revision: 0, lines: original.lines }])
  expect(JSON.stringify([saved, queue])).not.toMatch(/Private label|price|amount|customer|total|label|24000/i)
  const start = approval(saved, 'start')
  await expect(kitchen.confirm({ ...start, action: 'ready' }, owner)).rejects.toMatchObject(conflict)
  await expect(kitchen.confirm({ ...start, action: 'handoff' }, owner)).rejects.toMatchObject(conflict)
  await kitchen.confirm(start, owner)
  expect(await read()).toMatchObject({ stage: 'preparing', next: 'ready', paid: false })
  await confirm('ready')
  const ready = await read()
  expect(ready).toMatchObject({ stage: 'ready', paid: false })
  expect(ready.proof).toBeUndefined()
  const early = { ...start, operationId: randomUUID(), action: 'handoff' as const }
  await expect(kitchen.confirm(early, owner)).rejects.toMatchObject(conflict)
  expect(await holds.ticket(order.orderId)).toEqual(original)
}

test('OB-02F F1 · one KOT, preparation before payment, one paid handoff with no financial or stock effects', async () => {
  const team = await practice()
  const { read, store, holds, order, kitchen } = team
  const before = await balances(team)
  await unpaid(team)
  expect(await balances(team)).toEqual(before)
  const payment = await reviewed(store, order.basket, operator)
  const sale = await store.checkout(payment, operator)
  expect(sale.total).toBe(24000)
  const paid = await balances(team)
  await expect(holds.ticket(order.orderId)).rejects.toMatchObject(conflict)
  expect(await kitchen.queue(owner)).toMatchObject([{ number: 1, paid: true, stage: 'ready', revision: 0 }])
  const handoff = approval(await read(), 'handoff')
  const result = await kitchen.confirm(handoff, owner)
  expect(result).toEqual({ number: 1, revision: 0, action: 'handoff', at: kitchenClock().toISOString() })
  expect(await kitchen.queue(owner)).toEqual([])
  const final = await read()
  expect(final).toMatchObject({ stage: 'handed-over', updatedAt: result.at, paid: true })
  expect(final.proof).toBeUndefined()
  await expect(kitchen.confirm({ ...handoff, operationId: randomUUID() }, owner)).rejects.toMatchObject(conflict)
  expect(await store.checkout(payment, operator)).toEqual(sale)
  expect(await balances(team)).toEqual(paid)
  expect(await read()).toEqual(final)
})

test('OB-02F F1 · payment first invalidates an old approval and staff can then prepare and hand off', async () => {
  const { read, pay, kitchen, confirm, store, order, outlet } = await practice()
  const stale = approval(await read(), 'start')
  await pay()
  expect(await read()).toMatchObject({ number: 1, stage: 'received', paid: true, revision: 0 })
  await expect(kitchen.confirm(stale, owner)).rejects.toMatchObject(conflict)
  for (const action of ['start', 'ready', 'handoff'] as const) await confirm(action)
  const { events } = await store.activity.read({ search: 'Kitchen ' })
  const entries = events.filter(event => event.action.startsWith('Kitchen '))
  expect(entries.map(event => event.action)).toEqual(['Kitchen handoff', 'Kitchen ready', 'Kitchen preparation'])
  for (const event of entries) {
    expect(event).toMatchObject({ actor: operator, outlet: 'CAF', details: 'KOT 1 · Revision 0 · CAF',
      links: [order.orderId, expect.any(String), outlet.id] })
  }
  expect(JSON.stringify([entries, await read()])).not.toMatch(/Private label|price|customer|total|label|24000/i)
})

test('OB-02F F2 · an amendment resets real work only. Cancellation stops preparation without losing the notice', async () => {
  const { read, confirm, kitchen, order, holds } = await practice()
  await confirm('start')
  const stale = approval(await read(), 'ready')
  await confirm('ready')
  const same = { ...order.amendment, operationId: randomUUID(), quantity: 2 }
  await holds.amend(same, operator)
  expect(await read()).toMatchObject({ revision: 0, stage: 'ready' })
  await holds.amend(order.amendment, operator)
  const amended = [{ name: 'Cappuccino', quantity: 1 }]
  expect(await read()).toMatchObject({ revision: 1, stage: 'received', lines: amended })
  expect(await holds.ticket(order.orderId)).toMatchObject({ lines: [{ quantity: 2 }], amendments: [{ lines: amended }] })
  await confirm('start')
  await expect(kitchen.confirm(stale, owner)).rejects.toMatchObject(conflict)
  const next = approval(await read(), 'ready')
  const notice = await holds.cancelHeldOrder(order.cancel(1), operator)
  await expect(kitchen.confirm(next, owner)).rejects.toMatchObject(conflict)
  await expect(read()).rejects.toMatchObject(conflict)
  await expect(holds.ticket(order.orderId)).rejects.toMatchObject(conflict)
  expect(await kitchen.queue(owner)).toEqual([])
  expect(await holds.readCancellation('1', operator)).toEqual(notice)
  await holds.hold(kitchenOrder(order.hold.label).hold, operator)
  expect(await kitchen.queue(owner)).toMatchObject([{ number: 2, revision: 0, stage: 'received' }])
})

test('OB-02F F2 · changed service, quantity or product independently replace old readiness with actual paid instructions', async () => {
  const { store, holds, kitchen, order } = await practice()
  await stockLatte(store)
  const changes = [
    { service: 'Takeaway' as const, productId: 'coffee', quantity: 2, name: 'Cappuccino' },
    { service: 'Dine in' as const, productId: 'coffee', quantity: 1, name: 'Cappuccino' },
    { service: 'Dine in' as const, productId: 'latte', quantity: 2, name: 'Iced Latte' },
  ]
  for (const [i, { service, productId, quantity, name }] of changes.entries()) {
    const current = i ? kitchenOrder() : order
    if (i) await holds.hold(current.hold, operator)
    const check = () => kitchen.ticket(i + 1, owner)
    for (const action of ['start', 'ready'] as const) await kitchen.confirm(approval(await check(), action), owner)
    const changed = { ...current.basket, service, items: [{ productId, quantity }] }
    await payReviewed(store, changed, operator)
    expect(await check()).toMatchObject({ service, revision: 1, paid: true, stage: 'received', changedAtPayment: true,
      next: 'start', lines: [{ name, quantity }] })
    for (const action of ['start', 'ready', 'handoff'] as const) await kitchen.confirm(approval(await check(), action), owner)
  }
  expect(await kitchen.queue(owner)).toEqual([])
})
