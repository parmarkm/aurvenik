import { randomUUID, scryptSync } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { sql } from 'drizzle-orm'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import { expect, test } from 'vitest'
import type { ClosingRecord } from '../../shared/closing'
import { directoryInputSchema, type DirectoryInput } from '../../shared/directory'
import { bindActivityClock } from './activity/context'
import { install } from './activity/schema'
import { closingStore, createClosing, createClosingRecords } from './closing'
import { createDirectory, directoryStore } from './staffDirectory'

const clock = () => new Date('2026-12-14T09:00:00Z')
const password = 'staff-test-password'
type Store = ReturnType<typeof directoryStore>

function input(revision: number, username: string, role: DirectoryInput['role'], active = true): DirectoryInput {
  return { revision, username, role, active, operationId: randomUUID() }
}

async function withDirectory(check: (staff: Store, db: PgliteDatabase) => Promise<void>) {
  const client = new PGlite()
  try {
    const db = drizzle(client)
    await db.execute(createClosing)
    await db.execute(createClosingRecords)
    await db.execute(createDirectory)
    for (const statement of install) await db.execute(sql.raw(statement))
    bindActivityClock(db, clock)
    await check(directoryStore(db, clock), db)
  } finally { await client.close() }
}

async function bootstrap(staff: Store) {
  const owner = input(0, 'owner', 'admin')
  expect(await staff.read()).toEqual({ revision: 0, accounts: [] })
  expect(directoryInputSchema.safeParse({ ...owner, password: 'short' }).success).toBe(false)
  await expect(staff.save({ ...owner, role: 'cashier', password }, 'local-demo')).rejects.toThrow()
  await expect(staff.save(owner, 'local-demo')).rejects.toThrow()
  await expect(staff.save({ ...owner, password }, 'local-demo')).rejects.toMatchObject({ statusCode: 403 })
  const first = { operationId: owner.operationId, username: owner.username, password }
  const created = await staff.setup(first)
  await expect(staff.setup(first)).rejects.toMatchObject({ statusCode: 409 })
  expect(created).toEqual({ revision: 1, accounts: [{ username: 'owner', role: 'admin', active: true }] })
}

async function addCashier(staff: Store, db: PgliteDatabase) {
  const cashier = { ...input(1, 'counter', 'cashier'), password }
  let commits = 0
  const save = () => staff.save(cashier, 'owner', () => { commits++ })
  const [result, retry] = await Promise.all([save(), save()])
  expect(commits).toBe(1)
  expect(result.revision).toBe(2)
  expect(result).toEqual(retry)
  const audit = await db.execute(sql`SELECT actor FROM staff_directory_events WHERE operation_id = ${cashier.operationId}`)
  expect(audit.rows).toEqual([{ actor: 'owner' }])
  await expect(staff.save({ ...cashier, password: password + '2' }, 'owner')).rejects.toMatchObject({ statusCode: 409 })
  await expect(staff.save(cashier, 'counter')).rejects.toMatchObject({ statusCode: 403 })
  await expect(staff.save({ ...cashier, operationId: randomUUID() }, 'owner')).rejects.toMatchObject({ statusCode: 409 })
  return { result, save }
}

async function resetPassword(staff: Store) {
  const original = await staff.account('counter')
  const replacement = 'replacement-password'
  const change = { ...input(2, 'counter', 'cashier'), password: replacement }
  const updated = await staff.save(change, 'owner')
  expect(JSON.stringify(updated)).not.toContain(replacement)
  const saved = await staff.account('counter')
  expect(saved?.verifier).not.toBe(original?.verifier)
  const [salt, key] = saved!.verifier.split(':')
  expect(scryptSync(replacement, Buffer.from(salt, 'hex'), 64).toString('hex')).toBe(key)
  await staff.save(change, 'owner')
  expect(await staff.account('counter')).toEqual(saved)
}

test('bootstrap, account edits and retries preserve one authorized revision and a private password verifier', async () => {
  await withDirectory(async (staff, db) => {
    await bootstrap(staff)
    const { result, save } = await addCashier(staff, db)
    await resetPassword(staff)
    expect(await save()).toEqual(result)
    expect(await directoryStore(db, clock).read()).toMatchObject({ revision: 3 })
    await expect(staff.save(input(3, 'owner', 'admin', false), 'owner')).rejects.toThrow()
    await expect(staff.save(input(3, 'owner', 'chef'), 'owner')).rejects.toThrow()
    const chef = { ...input(3, 'baker', 'chef'), password }
    await expect(staff.save(chef, 'local-demo')).rejects.toThrow()
    await expect(staff.save(chef, 'counter')).rejects.toMatchObject({ statusCode: 403 })
    await staff.save(chef, 'owner')
    const helper = { ...input(4, 'runner', 'receiving-helper'), password }
    await expect(staff.save(helper, 'owner')).rejects.toThrow()
    await staff.save(input(4, 'counter', 'cashier', false), 'owner')
    expect(await staff.account('counter')).toBeUndefined()
    const updated = await staff.save({ ...helper, revision: 5, operationId: randomUUID() }, 'owner')
    expect(updated.accounts.filter(account => account.active)).toHaveLength(3)
    expect(updated.accounts).toContainEqual({ username: 'counter', role: 'cashier', active: false })
  })
}, 30_000)

async function submitPendingRecord(db: PgliteDatabase) {
  const day = '2026-12-14'
  const version = 'a'.repeat(64)
  const record: ClosingRecord = {
    input: { day, version, id: randomUUID(), cash: 0, counts: {} },
    preview: { day, version, secondSigner: 'counter', cutoff: '00:00', cash: 0, stock: [], orders: 0 },
    submittedAt: clock().toISOString(), submittedBy: 'owner',
  }
  await db.execute(sql`INSERT INTO night_closes (day, record) VALUES (${day}, ${JSON.stringify(record)}::jsonb)`)
  return record.input
}

test('a configured or pending second signer keeps counter access until the close has been signed', async () => {
  await withDirectory(async (staff, db) => {
    await bootstrap(staff)
    await addCashier(staff, db)
    const close = closingStore(db, clock, async (_, { day }) => ({ day, count: 0, total: 0, sales: [] }))
    await close.saveSettings({ cutoff: '00:00', secondSigner: 'counter' })
    await expect(staff.save(input(2, 'counter', 'chef'), 'owner')).rejects.toThrow()
    const { day, id } = await submitPendingRecord(db)
    await close.saveSettings({ cutoff: '00:00', secondSigner: 'owner' })
    await expect(staff.save(input(2, 'counter', 'cashier', false), 'owner')).rejects.toThrow()
    expect((await staff.read()).revision).toBe(2)
    await close.sign(day, 'counter', id)
    await staff.save(input(2, 'counter', 'chef'), 'owner')
    expect((await staff.account('counter'))?.role).toBe('chef')
  })
}, 30_000)

test('file migration imports the original verifier once and leaves later admin edits intact', async () => {
  await withDirectory(async staff => {
    const salt = Buffer.alloc(16, 5)
    const verifier = salt.toString('hex') + ':' + scryptSync(password, salt, 64).toString('hex')
    const owner = { username: 'owner', role: 'admin', verifier } as const
    const cashier = { username: 'counter', role: 'cashier', verifier } as const
    const overLimit = [owner, cashier, { ...cashier, username: 'second' }, { ...cashier, username: 'third' }]
    await expect(staff.seed(overLimit)).rejects.toThrow()
    await expect(staff.seed([{ ...owner, username: 'local-demo' }])).rejects.toThrow()
    expect(await staff.read()).toEqual({ revision: 0, accounts: [] })
    await staff.seed([owner, cashier])
    await staff.seed([owner, cashier])
    expect(await staff.account('owner')).toEqual(owner)
    const directory = await staff.read()
    expect(directory.revision).toBe(1)
    expect(JSON.stringify(directory)).not.toContain(verifier)
    const edited = await staff.save(input(1, 'counter', 'chef'), 'owner')
    await staff.seed([owner, cashier])
    expect(await staff.read()).toEqual(edited)
    expect(await staff.account('counter')).toEqual({ ...cashier, role: 'chef' })
  })
}, 30_000)
