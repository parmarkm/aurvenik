import { payReviewed, reviewed, stockCoffee } from '../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import { prepareSites } from '../../tests/sites-fixture'
import { openStore } from './index'

const clock = () => new Date('2026-12-13T09:00:00Z')
const conflict = { statusCode: 409 }
const actor = 'fixture-owner'

function order() {
  const productId = 'coffee'
  const operationId = randomUUID()
  const basket = { operationId, items: [{ productId, quantity: 2 }], service: 'Dine in' as const, menuRevision: 0 }
  const hold = { ...basket, label: 'Table 4' }
  const edit = (quantity = 1, expectedRevision = 0) => ({
    operationId: randomUUID(), orderId: operationId, productId, quantity, expectedRevision,
  })
  return { operationId, basket, hold, edit }
}

async function duplicateEdit(dir: string) {
  const { operationId, hold, edit } = order()
  const command = edit()
  const first = await openStore(dir, clock)
  try {
    const before = await first.holds.hold(hold)
    const result = { ...before, revision: 1, items: [{ productId: 'coffee', quantity: 1 }] }
    const confirm = () => first.holds.amend(command, actor)
    expect(await Promise.all([confirm(), confirm()])).toEqual([result, result])
    await expect(first.holds.amend(edit(3), actor)).rejects.toMatchObject(conflict)
    await expect(first.holds.amend(command, 'someone-else')).rejects.toMatchObject(conflict)
    await expect(first.holds.amend({ ...command, quantity: 3 }, actor)).rejects.toMatchObject(conflict)
  } finally { await first.close() }
  return { operationId, edit, command }
}

async function recoverAfterRestart(dir: string, { operationId, edit, command }: Awaited<ReturnType<typeof duplicateEdit>>) {
  const reopened = await openStore(dir, clock)
  try {
    const { holds } = reopened
    const [current] = await holds.list()
    expect(await holds.amend(command, actor)).toEqual(current)
    const original = [{ name: 'Cappuccino', quantity: 2 }]
    const amended = [{ name: 'Cappuccino', quantity: 1 }]
    const slip = { operationId: command.operationId, revision: 1, createdAt: clock().toISOString(),
      name: 'Cappuccino', before: 2, quantity: 1, lines: amended }
    expect(await holds.ticket(operationId)).toMatchObject({ lines: original, amendments: [slip] })
    await holds.amend(edit(3, 1), actor)
    expect(await holds.amend(command, actor)).toEqual(current)
    expect(await holds.ticket(operationId)).toMatchObject({
      lines: original, amendments: [slip, { revision: 2, before: 1, quantity: 3 }],
    })
    await holds.discard(operationId)
    await expect(holds.amend(command, actor)).rejects.toMatchObject(conflict)
    await expect(holds.ticket(operationId)).rejects.toMatchObject(conflict)
  } finally { await reopened.close() }
}

test('OB-02A-01/03 original, order and amendment survive restart and recover a lost reply once', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-amend-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  await recoverAfterRestart(dir, await duplicateEdit(dir))
  const db = new PGlite(dir)
  try {
    const { rows } = await db.query('SELECT result, slip FROM counter_hold_amendments')
    expect(rows).toEqual([{ result: null, slip: null }, { result: null, slip: null }])
  } finally { await db.close() }
}, 60000)

test('OB-02A-02/03 empty edits, bad lines, busy claims and stale payments preserve the last confirmed ticket', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(store.close)
  const { operationId, hold, edit, basket } = order()
  const { holds } = store
  const saved = await holds.hold(hold)
  expect(await holds.amend(edit(2), actor)).toEqual(saved)
  expect(await holds.ticket(operationId)).not.toHaveProperty('amendments')
  await expect(holds.amend(edit(0), actor)).rejects.toMatchObject({ statusCode: 400 })
  await expect(holds.amend({ ...edit(), productId: 'bread' }, actor)).rejects.toMatchObject({ statusCode: 400 })
  const claim = { operationId, claimId: randomUUID() }
  await stockCoffee(store, 2)
  const { reviewRef } = await reviewed(store, basket)
  await holds.claim({ ...claim, reviewRef })
  await expect(holds.amend(edit(), actor)).rejects.toMatchObject(conflict)
  await holds.release(claim)
  const updated = await holds.amend(edit(), actor)
  await expect(store.checkout(basket)).rejects.toMatchObject(conflict)
  expect(await holds.list()).toEqual([updated])
  const actual = { ...basket, items: updated.items }
  expect((await payReviewed(store, actual)).total).toBe(12000)
  await expect(holds.amend(edit(3, 1), actor)).rejects.toMatchObject(conflict)
  expect((await store.today()).count).toBe(1)
})

test('OB-02A-03 enforce active role and original outlet before writing or replaying', async () => {
  const store = await openStore(undefined, clock)
  onTestFinished(store.close)
  const { hold, edit } = order()
  await store.directory.setup({ operationId: randomUUID(), username: actor, password: randomUUID() })
  await store.directory.save({ operationId: randomUUID(), revision: 1, username: 'cook', role: 'chef', active: true, password: randomUUID() }, actor)
  await store.holds.hold(hold, actor)
  const input = edit()
  await expect(store.holds.amend(input, 'cook')).rejects.toMatchObject({ statusCode: 403 })
  await expect(store.holds.amend(input, 'unknown')).rejects.toMatchObject({ statusCode: 403 })
  const first = await store.holds.amend(input, actor)
  const { company, bakery, cafe } = await prepareSites(store)
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  await store.workforce.save({ id: randomUUID(), directoryRevision: 2, companyId: company.id, revision: 0,
    change: { kind: 'mapping', mapping } }, actor)
  await expect(store.holds.amend(input, actor)).rejects.toMatchObject({ statusCode: 403 })
  await expect(store.holds.amend(edit(3, 1), actor)).rejects.toMatchObject({ statusCode: 403 })
  expect(await store.holds.list()).toEqual([first])
})
