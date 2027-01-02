import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { kitchenClock, kitchenOrder, mapCounter, operator } from '../../../tests/hold-cancellation-fixture'
import { access, approval, barista, conflict, cook, forbidden, owner, practice } from '../../../tests/kitchen-progress-fixture'
import { asOperator, withSessionCheck } from '../../operator'
import { openStore } from '../index'

test('OB-02F F3 · exact concurrent confirmations converge. A different command needs a current review', async () => {
  const { read, store, holds, kitchen, confirm, pay, order } = await practice()
  await holds.hold(kitchenOrder('Another order').hold, operator)
  const first = approval(await read(), 'start')
  const second = approval(await kitchen.ticket(2, owner), 'start')
  await expect(kitchen.confirm({ ...first, operationId: order.orderId }, owner)).rejects.toMatchObject(conflict)
  const send = () => kitchen.confirm(first, owner)
  const [saved, retry] = await Promise.all([send(), send()])
  expect(retry).toEqual(saved)
  for (const patch of [{ proof: '0'.repeat(64) }, { action: 'ready' as const }, { ...second, operationId: first.operationId }]) {
    await expect(kitchen.confirm({ ...first, ...patch }, owner)).rejects.toMatchObject(conflict)
  }
  await kitchen.confirm(second, owner)
  await pay()
  await confirm('ready')
  const handoff = approval(await read(), 'handoff')
  const race = await Promise.allSettled([handoff, { ...handoff, operationId: randomUUID() }].map(input => kitchen.confirm(input, owner)))
  expect(race.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect(race.find(result => result.status === 'rejected')?.reason).toMatchObject(conflict)
  expect(await send()).toEqual(saved)
  expect(await kitchen.queue(owner)).toMatchObject([{ number: 2, stage: 'preparing' }])
  expect((await store.activity.read({ search: 'Kitchen preparation' })).events).toHaveLength(2)
  expect((await store.activity.read({ search: 'Kitchen handoff' })).events).toHaveLength(1)
})

test('OB-02F F3 · the final session check rolls back a handoff and its audit, preserving the reviewed status', async () => {
  const { read, kitchen, store, confirm, pay } = await practice()
  await pay()
  await confirm('start')
  await confirm('ready')
  const reviewed = await read()
  const command = approval(reviewed, 'handoff')
  let checks = 0
  const interrupted = new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks < 2, () => { kitchen.confirm(command, owner).then(resolve, reject) })
  })
  await expect(interrupted).rejects.toMatchObject(forbidden)
  expect(checks).toBe(2)
  expect(await read()).toEqual(reviewed)
  expect((await store.activity.read({ search: command.operationId })).events).toEqual([])
  await kitchen.confirm(command, owner)
  expect((await store.activity.read({ search: command.operationId })).events).toHaveLength(1)
})

test('OB-02F F3 · mismatched actor, claimed role, another cook’s approval and revoked replay are refused', async () => {
  const team = await practice()
  const { read, kitchen, store } = team
  await access(team, cook)
  await access(team, barista)
  const input = approval(await read(cook), 'start')
  const wrongSession = new Promise((resolve, reject) => {
    asOperator(barista.username, () => { kitchen.confirm(input, cook).then(resolve, reject) })
  })
  await expect(wrongSession).rejects.toMatchObject(forbidden)
  await expect(kitchen.confirm(input, { ...barista, role: 'chef' })).rejects.toMatchObject(forbidden)
  await expect(kitchen.confirm(input, owner)).rejects.toMatchObject(conflict)
  await access(team, cook)
  await expect(kitchen.confirm(input, cook)).rejects.toMatchObject(conflict)
  const fresh = approval(await read(cook), 'start')
  await kitchen.confirm(fresh, cook)
  await expect(kitchen.confirm(fresh, owner)).rejects.toMatchObject(forbidden)
  const ready = approval(await read(cook), 'ready')
  await access(team, cook, false)
  await expect(kitchen.queue(cook)).rejects.toMatchObject(forbidden)
  await expect(read(cook)).rejects.toMatchObject(forbidden)
  await expect(kitchen.confirm(ready, cook)).rejects.toMatchObject(forbidden)
  await expect(kitchen.confirm(fresh, cook)).rejects.toMatchObject(forbidden)
  expect((await store.activity.read({ search: fresh.operationId })).events).toMatchObject([{ actor: cook.username }])
})

test('OB-02F F3 · no implicit operator or retroactive outlet assignment for an unmapped hold', async () => {
  const store = await openStore(undefined, kitchenClock)
  onTestFinished(store.close)
  const { kitchen } = store.holds
  await store.holds.hold(kitchenOrder().hold)
  await expect(kitchen.queue(owner)).rejects.toMatchObject(forbidden)
  await mapCounter(store)
  expect(await kitchen.queue(owner)).toEqual([])
  await expect(kitchen.ticket(1, owner)).rejects.toMatchObject(conflict)
  await store.holds.hold(kitchenOrder('Mapped order').hold, operator)
  const valid = approval(await kitchen.ticket(2, owner), 'start')
  await expect(kitchen.confirm({ ...valid, number: 1 }, owner)).rejects.toMatchObject(conflict)
  expect(await kitchen.queue(owner)).toMatchObject([{ number: 2, stage: 'received' }])
})

async function loseReply(dir: string) {
  const { store, pay, read, confirm, kitchen } = await practice(dir)
  try {
    await confirm('start')
    await pay()
    expect(await read()).toMatchObject({ paid: true, stage: 'preparing' })
    await confirm('ready')
    const input = approval(await read(), 'handoff')
    const result = await kitchen.confirm(input, owner)
    return { input, result, sales: await store.today() }
  } finally { await store.close() }
}

test('OB-02F F3 · after lost response, a closed copy recovers the original time, sale and single handoff', async () => {
  const root = await mkdtemp(join(tmpdir(), 'aurvenik-kitchen-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const source = join(root, 'source'), restored = join(root, 'restored')
  const { input, result, sales } = await loseReply(source)
  await cp(source, restored, { recursive: true })
  const later = () => new Date(kitchenClock().getTime() + 60_000)
  const store = await openStore(restored, later)
  try {
    const { kitchen } = store.holds
    expect(await kitchen.queue(owner)).toEqual([])
    expect(await kitchen.ticket(1, owner)).toMatchObject({ stage: 'handed-over', updatedAt: result.at })
    expect(await kitchen.confirm(input, owner)).toEqual(result)
    await expect(kitchen.confirm({ ...input, operationId: randomUUID() }, owner)).rejects.toMatchObject(conflict)
    expect(await store.today()).toEqual(sales)
    expect((await store.activity.read({ search: input.operationId })).events).toHaveLength(1)
  } finally { await store.close() }
}, 60_000)
