import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { SupplyInput } from '../../../shared/supply'
import { prepareSites } from '../../../tests/sites-fixture'
import { installActivity } from '../activity'
import { openStore } from '../index'
import { supplyStore } from './index'

const clock = () => new Date('2026-12-20T10:00:00Z')
const owner = { username: 'fixture-owner', role: 'admin' } as const
const chef = { username: 'kitchen', role: 'chef' } as const
const data = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const evidence = { name: 'private-delivery.png', type: 'image/png', data }

function draft(siteId: string, reference = 'DN01'): SupplyInput {
  return {
    operationId: randomUUID(), siteId, revision: 0, evidence,
    change: {
      action: 'delivery', supplier: 'Test Mill', reference, code: 'ING-0001', lot: 'LOT01',
      date: '2026-12-20', accepted: 1000, damaged: 0,
    },
  }
}

async function interruptAudit(dir: string, input: SupplyInput) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    await installActivity(db, clock)
    await client.exec('ALTER TABLE operator_activity ADD CONSTRAINT reject_event CHECK (false) NOT VALID')
    await expect(supplyStore(db, clock).save(input, owner)).rejects.toThrow()
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT reject_event')
  } finally { await client.close() }
}

async function retry(dir: string, input: SupplyInput) {
  const store = await openStore(dir, clock)
  try {
    expect(await store.supply.read(owner)).toMatchObject({ entries: [], lots: [] })
    await expect(store.supply.file(input.operationId, owner)).rejects.toThrow()
    return await store.supply.save(input, owner)
  } finally { await store.close() }
}

test('PUR-09 audit rollback, restart and replay preserve a single delivery and protected original', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'supply-practice-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const initial = await openStore(dir, clock)
  const { bakery } = await prepareSites(initial)
  const input = draft(bakery.id)
  await initial.close()
  await interruptAudit(dir, input)
  const saved = await retry(dir, input)
  const store = await openStore(dir, clock)
  onTestFinished(() => store.close())
  expect(await store.supply.save(input, owner)).toEqual(saved)
  expect(await store.supply.file(input.operationId, owner)).toEqual(evidence)
  const changed = { ...input, evidence: { ...evidence, name: 'other.png' } }
  await expect(store.supply.save(changed, owner)).rejects.toMatchObject({ statusCode: 409 })
  const other = { username: 'other', role: 'admin' } as const
  await expect(store.supply.save(input, other)).rejects.toMatchObject({ statusCode: 409 })
  const book = await store.supply.read(owner)
  expect(book.entries).toEqual([saved])
  expect(JSON.stringify(book)).not.toContain(data)
  const { events } = await store.activity.read({ search: input.operationId })
  expect(events).toMatchObject([{ actor: owner.username }])
  expect(JSON.stringify(events)).not.toContain(evidence.name)
}, 90_000)

async function team() {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  const { directory, workforce } = store
  await directory.setup({ operationId: randomUUID(), username: owner.username, password: randomUUID() })
  await directory.save({ operationId: randomUUID(), revision: 1, ...chef, password: randomUUID(), active: true }, owner.username)
  const { company, bakery, cafe } = await prepareSites(store)
  const stamp = { companyId: company.id, directoryRevision: 2 }
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  const bind = () => workforce.save({
    ...stamp, id: randomUUID(), revision: 0, change: { kind: 'mapping', mapping },
  }, owner.username)
  const assign = (revision: number, receive: boolean) => workforce.save({
    ...stamp, id: randomUUID(), revision,
    change: {
      kind: 'employee', employee: {
        name: 'Test Person', username: chef.username, job: 'Baker', code: 'B01', active: true,
        duties: receive ? ['materialReceipt'] : [],
      },
    },
  }, owner.username)
  return { supply: store.supply, bind, assign, bakery, cafe }
}

test('PUR-08 P04 mapping scopes reads, evidence and writes, including retries after revocation', async () => {
  const { supply, bind, assign, bakery, cafe } = await team()
  const privateFile = draft(cafe.id)
  await supply.save(privateFile, owner)
  await expect(supply.read(chef)).rejects.toMatchObject({ statusCode: 403 })
  await bind()
  expect(await supply.read(chef)).toMatchObject({ sites: [bakery], entries: [], lots: [] })
  await expect(supply.save(draft(cafe.id, 'DN02'), chef)).rejects.toMatchObject({ statusCode: 403 })
  await expect(supply.file(privateFile.operationId, chef)).rejects.toMatchObject({ statusCode: 403 })
  await assign(1, true)
  const input = draft(bakery.id, 'DN02')
  await supply.save(input, chef)
  expect(await supply.file(input.operationId, chef)).toEqual(evidence)
  await assign(2, false)
  await expect(supply.read(chef)).rejects.toMatchObject({ statusCode: 403 })
  await expect(supply.file(input.operationId, chef)).rejects.toMatchObject({ statusCode: 403 })
  await expect(supply.save(input, chef)).rejects.toMatchObject({ statusCode: 403 })
  expect((await supply.read(owner)).lots).toHaveLength(2)
})

test('PUR-04,09 activity failure rolls back the invoice register and the match together', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'supply-invoice-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const initial = await openStore(dir, clock)
  const { bakery } = await prepareSites(initial)
  const { operationId: receiptId } = await initial.supply.save(draft(bakery.id), owner)
  await initial.close()
  const input: SupplyInput = {
    ...draft(bakery.id), revision: 1,
    change: {
      action: 'invoice', invoiceDate: '2026-12-20', invoiceNumber: 'PRIVATE001', supplier: 'Test Mill',
      lines: [{ receiptId, quantity: 1000, base: 100, freight: 0, discount: 0, cgst: 0, sgst: 0, igst: 0, cess: 0 }],
    },
  }
  await interruptAudit(dir, input)
  const store = await openStore(dir, clock)
  onTestFinished(() => store.close())
  expect(await store.supply.read(owner)).toMatchObject({ bills: [], lots: [{ unbilled: 1000 }] })
  await store.supply.save(input, owner)
  const { events } = await store.activity.read({ search: input.operationId })
  expect(events).toMatchObject([{ actor: owner.username }])
  expect(JSON.stringify(events)).not.toMatch(/PRIVATE001|Test Mill|private-delivery/)
}, 90_000)
