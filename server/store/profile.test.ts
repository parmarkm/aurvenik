import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test } from 'vitest'
import type { ProfileInput } from '../../shared/profile'
import { installActivity } from './activity'
import { openStore } from './index'
import { profileStore } from './profile'

async function interruptAudit(dir: string, input: ProfileInput) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    const clock = () => new Date()
    await installActivity(db, clock)
    await client.exec(`ALTER TABLE operator_activity ADD CONSTRAINT interrupt_profile
      CHECK (action <> 'Company profile updated')`)
    await expect(profileStore(db, clock).saveProfile(input, 'owner')).rejects.toThrow()
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT interrupt_profile')
  } finally {
    await client.close()
  }
}

async function initialize(dir: string): Promise<ProfileInput> {
  const store = await openStore(dir)
  const company = await store.company.create({
    id: randomUUID(), expected: null, companyType: 'private-limited', legalName: 'Practice Private Limited',
  }, 'owner')
  await store.close()
  return { id: randomUUID(), companyId: company.id, recordId: company.id,
    section: 'details', revision: 0, values: { abbreviation: 'PPL' } }
}

test('failed activity rolls back the revision, which is safe to retry before and after restart', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'profile-rollback-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const input = await initialize(dir)
  await interruptAudit(dir, input)
  const store = await openStore(dir)
  expect(await store.company.profile()).toMatchObject({ revision: 0, records: [] })
  expect((await store.activity.read({ search: input.id })).events).toEqual([])
  const saved = await store.company.saveProfile(input, 'owner')
  await store.close()
  const reopened = await openStore(dir)
  onTestFinished(() => reopened.close())
  expect(await reopened.company.saveProfile(input, 'owner')).toEqual(saved)
  expect(await reopened.company.profile()).toMatchObject({ revision: 1, records: [saved] })
  expect((await reopened.activity.read({ search: input.id })).events).toHaveLength(1)
}, 60_000)
