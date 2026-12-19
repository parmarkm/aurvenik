import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { CompanyInput } from '../../shared/company'
import { installActivity } from './activity'
import { companyStore } from './company'
import { openStore } from './index'

async function failDuringAudit(dir: string, input: CompanyInput) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    const clock = () => new Date()
    await installActivity(db, clock)
    await client.exec(`ALTER TABLE operator_activity ADD CONSTRAINT interrupt_company
      CHECK (action <> 'Legal company created')`)
    await expect(companyStore(db, clock).create(input, 'owner')).rejects.toThrow()
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT interrupt_company')
  } finally {
    await client.close()
  }
}

test('failed audit rolls back creation before restart and the same approval can then commit once', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'company-rollback-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const input: CompanyInput = {
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Practice Private Limited',
  }
  await (await openStore(dir)).close()
  await failDuringAudit(dir, input)
  const store = await openStore(dir)
  expect(await store.company.read()).toBeNull()
  expect((await store.activity.read({ search: input.id })).events).toEqual([])
  const saved = await store.company.create(input, 'owner')
  await store.close()
  const restarted = await openStore(dir)
  try {
    expect(await restarted.company.read()).toEqual(saved)
    expect(await restarted.company.create(input, 'owner')).toEqual(saved)
    expect((await restarted.activity.read({ search: input.id })).events).toHaveLength(1)
  } finally {
    await restarted.close()
  }
}, 60_000)
