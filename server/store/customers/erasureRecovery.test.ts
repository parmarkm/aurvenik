import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { Customer, CustomerErasure } from '../../../shared/customers'
import {
  customerClock, customerInput, customerLookup, customerOwner as owner, editCustomer, setupCustomers,
} from '../../../tests/customerFixture'
import { openStore } from '../index'

type Store = Awaited<ReturnType<typeof openStore>>

async function useStore<T>(path: string, run: (store: Store) => Promise<T>) {
  const store = await openStore(path, customerClock)
  try { return await run(store) } finally { await store.close() }
}

async function inspect(path: string, run: (client: PGlite) => Promise<void>) {
  const client = new PGlite(path)
  try { await run(client) } finally { await client.close() }
}

async function legacy(path: string) {
  const input = customerInput({ email: 'private@example.test', birthday: '02-29', campaign: true })
  const customer = await useStore(path, async store => {
    await setupCustomers(store)
    return store.customers.save(input, owner)
  })
  // Model the previous schema on this isolated fixture. A migration must not
  // invent notice or adult evidence for a previously saved approval.
  await inspect(path, async db => {
    await db.exec('DROP TABLE customer_erasures; ALTER TABLE customer_events DROP COLUMN notice')
  })
  return { customer, input }
}

async function upgrade(path: string, first: Customer) {
  return useStore(path, async ({ customers }) => {
    const proof = {
      id: first.id, revision: first.revision, challengeId: randomUUID(), operationId: randomUUID(),
      verifiedAt: customerClock().toISOString(),
    }
    const verified = await customers.verify(proof, owner)
    const edit = editCustomer(verified, { name: 'Corrected Visitor', phone: '8888999900', email: 'new@example.test' })
    const current = await customers.save(edit, owner, 'DPDP-1')
    const request: CustomerErasure = {
      id: current.id, revision: current.revision, operationId: randomUUID(),
      confirmed: true, identityChecked: true, retentionChecked: true,
    }
    return { proof, edit, current, request }
  })
}

async function rollback(path: string, request: CustomerErasure, current: Customer) {
  await inspect(path, async db => {
    const { rows } = await db.query('SELECT notice FROM customer_events ORDER BY revision')
    expect(rows).toEqual([{ notice: null }, { notice: null }, { notice: { version: 'DPDP-1', adult: true } }])
    await db.exec("ALTER TABLE operator_activity ADD CONSTRAINT stop_erasure CHECK (action <> 'Customer erasure') NOT VALID")
  })
  await useStore(path, async ({ customers, activity }) => {
    await expect(customers.erase!(request, owner)).rejects.toThrow()
    expect(await customers.find!(customerLookup(current), owner)).toEqual(current)
    expect((await activity.read({ search: request.operationId })).events).toEqual([])
  })
  await inspect(path, async db => {
    await db.exec('ALTER TABLE operator_activity DROP CONSTRAINT stop_erasure')
  })
}

async function verifyRedaction(path: string) {
  await inspect(path, async db => {
    const { rows } = await db.query<Record<string, unknown>>('SELECT * FROM customer_events ORDER BY revision')
    expect(rows).toHaveLength(3)
    for (const row of rows) {
      expect(row.fingerprint).toEqual('erased')
      expect(row.result).toEqual({
        id: row.customer_id, actor: owner.username, companyId: row.company_id, revision: row.revision, erased: true,
      })
    }
    const audit = await db.query('SELECT * FROM operator_activity')
    const log = await db.query('SELECT * FROM customer_erasures')
    const text = JSON.stringify([rows, audit.rows, log.rows])
    expect(text).not.toMatch(/Visitor|9876543210|8888999900|example\.test|02-29|verifiedAt/)
    expect(log.rows).toHaveLength(1)
  })
}

test('DP-03 · upgrade, audit failure, retry and restart cannot reveal prior profiles or reuse a verification', async () => {
  const path = await mkdtemp(join(tmpdir(), 'customer-erasure-'))
  onTestFinished(() => rm(path, { recursive: true, force: true, maxRetries: 3 }))
  const { customer, input } = await legacy(path)
  const { proof, edit, current, request } = await upgrade(path, customer)
  await rollback(path, request, current)
  expect(await useStore(path, store => store.customers.erase!(request, owner))).toEqual({ erased: true })
  await verifyRedaction(path)
  await useStore(path, async ({ customers, activity }) => {
    expect(await customers.erase!(request, owner)).toEqual({ erased: true })
    expect((await activity.read({ search: request.operationId })).events).toHaveLength(1)
    expect(await customers.find!(customerLookup(current), owner)).toBeNull()
    expect(await customers.find!(customerLookup(customer), owner)).toBeNull()
    await expect(customers.save(input, owner)).rejects.toMatchObject({ statusCode: 409 })
    await expect(customers.verify(proof, owner)).rejects.toMatchObject({ statusCode: 409 })
    await expect(customers.save(edit, owner, 'DPDP-1')).rejects.toMatchObject({ statusCode: 409 })
  })
}, 90000)
