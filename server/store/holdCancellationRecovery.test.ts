import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { CancelHold } from '../../shared/holds'
import { openBakeryFixture } from '../../tests/bakery-store'
import { kitchenClock, kitchenOrder, mapCounter, operator } from '../../tests/hold-cancellation-fixture'
import { activityStore, installActivity } from './activity'
import { heldStore } from './holds'
import { openStore } from './index'
import { preparePracticeStock } from './practiceStock'

async function prepare() {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-cancellation-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const store = await openBakeryFixture(dir, kitchenClock)
  try {
    await mapCounter(store)
    await preparePracticeStock(store)
    const { hold, orderId, amendment, cancel } = kitchenOrder('Table 4', 'bread')
    await store.stock.reserve({ orderId, command: randomUUID(), items: hold.items })
    await store.holds.hold(hold)
    await store.holds.amend(amendment, operator)
    return { dir, command: cancel(1), stock: await store.stock.read() }
  } finally { await store.close() }
}

async function interrupt(client: PGlite, command: CancelHold) {
  const db = drizzle(client)
  await installActivity(db, kitchenClock)
  const holds = heldStore(db, kitchenClock, async () => false, () => '2026-12-13')
  const log = () => activityStore(db).read({ search: command.operationId })
  const review = () => holds.reviewCancellation(command.orderId, operator)
  const before = await review()
  expect(before.reservedUnits).toBe(1)
  const submit = () => holds.cancelHeldOrder(command, operator)
  await client.exec("ALTER TABLE counter_stock_orders ADD CONSTRAINT reject_release CHECK (state <> 'cancelled') NOT VALID")
  await expect(submit()).rejects.toThrow()
  await client.exec('ALTER TABLE counter_stock_orders DROP CONSTRAINT reject_release')
  expect(await review()).toEqual(before)
  await client.exec("ALTER TABLE operator_activity ADD CONSTRAINT reject_audit CHECK (action <> 'Held order discarded') NOT VALID")
  await expect(submit()).rejects.toThrow()
  await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT reject_audit')
  expect(await review()).toEqual(before)
  expect((await log()).events).toEqual([])
  await expect(holds.readCancellation(command.operationId, operator)).rejects.toMatchObject({ statusCode: 409 })
  const saved = await submit()
  expect((await log()).events).toHaveLength(1)
  return saved
}

async function verifyErasure(client: PGlite) {
  const holds = await client.query('SELECT held, ticket_lines, active_label, claim_id, claim_until FROM counter_holds')
  expect(holds.rows).toEqual([{ held: null, ticket_lines: null, active_label: null, claim_id: null, claim_until: null }])
  const changes = await client.query('SELECT result, slip FROM counter_hold_amendments')
  expect(changes.rows).toEqual([{ result: null, slip: null }])
}

test('OB-02B-04/06 reservation and audit failure roll back. Lost reply after restart recovers one redacted notice', async () => {
  const { dir, command, stock } = await prepare()
  const client = new PGlite(dir)
  const saved = await interrupt(client, command).then(async result => {
    await verifyErasure(client)
    return result
  }).finally(() => client.close())
  const reopened = await openStore(dir, () => new Date('2026-12-14T10:01:00Z'))
  try {
    const { holds } = reopened
    const retry = () => holds.cancelHeldOrder(command, operator)
    expect(await Promise.all([retry(), retry()])).toEqual([saved, saved])
    expect(await holds.readCancellation('0001', operator)).toEqual(saved)
    expect((await reopened.activity.read({ search: command.operationId })).events).toHaveLength(1)
    expect((await reopened.stock.read()).bread.outlet).toBe(stock.bread.outlet + 1)
    expect((await reopened.today()).count).toBe(0)
    await expect(holds.ticket(command.orderId)).rejects.toMatchObject({ statusCode: 409 })
  } finally { await reopened.close() }
}, 60_000)
