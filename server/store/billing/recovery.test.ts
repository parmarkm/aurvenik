import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { BillApproval } from '../../../shared/billing'
import { billingClock, billingOwner, setupBilling, walkIn, wholesale } from '../../../tests/billingFixture'
import { openStore } from '../index'

async function prepare(path: string) {
  const store = await openStore(path, billingClock, true)
  try {
    const { cafe, proposal, save, read } = await setupBilling(store)
    const billed = await save({ kind: 'issue', order: wholesale(cafe.id) })
    const input = await proposal({ kind: 'issue', order: walkIn(cafe.id) })
    return { input, before: await read(), books: await store.books.books(), stock: await store.inventory.read(), billed }
  } finally { await store.close() }
}

async function setFailure(path: string, enabled: boolean) {
  const client = new PGlite(path)
  try {
    if (enabled) {
      await client.exec("ALTER TABLE operator_activity ADD CONSTRAINT sal_interrupt CHECK (action <> 'Sales billing') NOT VALID")
    } else await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT sal_interrupt')
  } finally { await client.close() }
}

type Snapshot = Awaited<ReturnType<typeof prepare>>

async function unchanged(path: string, { before, books, stock, input, billed }: Snapshot, fail = false) {
  const store = await openStore(path, billingClock, true)
  try {
    if (fail) await expect(store.billing.save(input, billingOwner)).rejects.toThrow()
    expect(await store.billing.read(billingOwner)).toEqual(before)
    expect(await store.billing.document(billed.id, billingOwner)).toEqual(billed.document)
    expect(await store.books.books()).toEqual(books)
    expect(await store.inventory.read()).toEqual(stock)
    expect((await store.today()).count).toBe(0)
    expect((await store.activity.read({ search: input.id })).events).toHaveLength(0)
  } finally { await store.close() }
}

async function issue(path: string, input: BillApproval) {
  const store = await openStore(path, billingClock, true)
  try {
    const entry = await store.billing.save(input, billingOwner)
    expect(entry.document?.number).toBe('TI/2026/000002')
    expect(await store.today()).toMatchObject({ count: 1, total: 12000 })
    const { events } = await store.activity.read({ search: input.id })
    expect(events).toMatchObject([{ action: 'Sales billing', actor: billingOwner.username }])
    expect(JSON.stringify(events)).not.toMatch(/12000|₹|Cappuccino/)
    return entry
  } finally { await store.close() }
}

test('SAL-10 · failed audit rolls back checkout, ledger and fiscal sequence. Restore and retry are independent', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aurvenik-billing-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const data = join(dir, 'practice')
  const copy = join(dir, 'restore')
  const snapshot = await prepare(data)
  await cp(data, copy, { recursive: true })
  await setFailure(data, true)
  await unchanged(data, snapshot, true)
  await setFailure(data, false)
  const entry = await issue(data, snapshot.input)
  expect(await issue(data, snapshot.input)).toEqual(entry)
  await unchanged(copy, snapshot)
}, 90_000)
