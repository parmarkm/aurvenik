import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { CustomerInput } from '../../../shared/customers'
import {
  customerClock, customerInput, customerLookup, customerOwner as owner, editCustomer, setupCustomers,
} from '../../../tests/customerFixture'
import { openStore } from '../index'

async function enrollment(path: string) {
  const store = await openStore(path, customerClock)
  try {
    await setupCustomers(store)
    return await store.customers.save(customerInput({ contact: true, campaign: true }), owner)
  } finally { await store.close() }
}

async function interrupt(path: string, enable: boolean) {
  const client = new PGlite(path)
  try {
    if (enable) {
      await client.exec("ALTER TABLE operator_activity ADD CONSTRAINT block_change CHECK (action <> 'Customer record') NOT VALID")
    } else await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT block_change')
  } finally { await client.close() }
}

async function retry(path: string, input: CustomerInput) {
  const store = await openStore(path, customerClock)
  try {
    const result = await store.customers.save(input, owner)
    expect((await store.customers.lookup(customerLookup(result), owner)).customer).toEqual(result)
    const { events } = await store.activity.read({ search: input.operationId })
    expect(events).toMatchObject([{ details: 'permissions · revision 2', actor: owner.username }])
    return result
  } finally { await store.close() }
}

test('CUS-04,09 · activity failure rolls back a withdrawal. Restore preserves the confirmed choice and its retry', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'profile-recovery-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true, maxRetries: 3 }))
  const source = join(dir, 'source'), copy = join(dir, 'restored')
  const first = await enrollment(source)
  const input = editCustomer(first, { campaign: false })
  await interrupt(source, true)
  const store = await openStore(source, customerClock)
  try {
    await expect(store.customers.save(input, owner)).rejects.toThrow()
    expect((await store.customers.lookup(customerLookup(first), owner)).customer).toEqual(first)
    expect((await store.activity.read({ search: input.operationId })).events).toEqual([])
  } finally { await store.close() }
  await interrupt(source, false)
  const result = await retry(source, input)
  expect(result.profile).toMatchObject({ campaign: false, contact: true })
  await cp(source, copy, { recursive: true })
  expect(await retry(copy, input)).toEqual(result)
  const restored = await openStore(copy, customerClock)
  try {
    const stale = { ...input, operationId: randomUUID() }
    await expect(restored.customers.save(stale, owner)).rejects.toMatchObject({ statusCode: 409 })
  } finally { await restored.close() }
}, 90000)
