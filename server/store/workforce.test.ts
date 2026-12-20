import { randomUUID } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { Employee, WorkforceInput } from '../../shared/workforce'
import { prepareSites } from '../../tests/sites-fixture'
import { installActivity } from './activity'
import { asApproval } from '../operator'
import { openStore } from './index'
import { workforceStore } from './workforce'

const owner = 'fixture-owner'
const chef = { username: 'kitchen', role: 'executive-chef' } as const
const person: Employee = { code: 'E01', name: 'Sample Person', job: 'Kitchen supervisor', active: true, username: '', duties: [] }
const linked: Employee = { ...person, username: chef.username, duties: ['materialReceipt', 'bakeryReview'] }
const clock = () => new Date('2026-12-20T09:00:00Z')
type Store = Awaited<ReturnType<typeof openStore>>

async function prepare(store: Store) {
  await store.directory.setup({ operationId: randomUUID(), username: owner, password: randomUUID() })
  await store.directory.save({
    operationId: randomUUID(), revision: 1, ...chef, password: randomUUID(), active: true,
  }, owner)
  const { company, bakery, cafe } = await prepareSites(store)
  const stamp = { directoryRevision: 2, companyId: company.id }
  const mapping = { bakeryId: bakery.id, outletId: cafe.id }
  const bind: WorkforceInput = { ...stamp, revision: 0, id: randomUUID(), change: { kind: 'mapping', mapping } }
  const proposal = (employee: Employee, revision = 1): WorkforceInput => ({
    ...stamp, id: randomUUID(), revision, change: { kind: 'employee', employee },
  })
  return { bind, proposal }
}

async function practice() {
  const store = await openStore(undefined, clock)
  onTestFinished(() => store.close())
  return { ...await prepare(store), ...store }
}

test('EMP-002,003 people can work without logins and a later assignment takes effect only at the mapped site', async () => {
  const { directory, workforce, proposal, bind } = await practice()
  const created = await workforce.save(proposal(person, 0), owner)
  expect(await workforce.scope(chef)).toBeUndefined()
  expect((await directory.read()).accounts).toHaveLength(2)
  const mapped = await workforce.save({ ...bind, revision: 1 }, owner)
  const assigned = await workforce.save(proposal(linked, 2), owner)
  expect(await workforce.read()).toMatchObject({ revision: 3, history: [created, mapped, assigned], employees: [linked] })
  expect(await workforce.scope(chef)).toEqual({
    blocked: false, dispatch: false, materialReceipt: true, productReceipt: false, review: ['bakery'],
  })
  const corrected = { ...linked, name: 'Revised Person', duties: [] }
  await workforce.save(proposal(corrected, 3), owner)
  expect((await workforce.read()).employees).toEqual([corrected])
  expect(await workforce.scope(chef)).toMatchObject({ materialReceipt: false, review: [] })
  const archive = proposal({ ...corrected, active: false }, 4)
  await expect(workforce.save(archive, owner)).rejects.toThrow()
  await directory.save({ operationId: randomUUID(), revision: 2, ...chef, active: false }, owner)
  await workforce.save({ ...archive, directoryRevision: 3 }, owner)
  expect(await workforce.scope(chef)).toMatchObject({ blocked: true })
})

test('EMP-004 concurrent requests yield one change, one audit and one post-commit notification', async () => {
  const { workforce, activity, proposal, bind } = await practice()
  await workforce.save(bind, owner)
  const input = proposal(linked)
  const revoke = vi.fn()
  const save = () => workforce.save(input, owner, revoke)
  const [first, same] = await Promise.all([save(), save()])
  expect(first).toEqual({ ...input, actor: owner, revision: 2, at: clock().toISOString() })
  expect(same).toEqual(first)
  expect(revoke.mock.calls).toEqual([[chef.username]])
  const events = await activity.read({ search: input.id })
  expect(events.events).toMatchObject([{ actor: owner }])
  expect(JSON.stringify(events)).not.toMatch(/Sample Person|Kitchen supervisor|verifier|password/)
  const altered = { ...proposal({ ...linked, name: 'Other' }), id: input.id }
  await expect(workforce.save(altered, owner, revoke)).rejects.toMatchObject({ statusCode: 409 })
  await expect(workforce.save(input, chef.username, revoke)).rejects.toMatchObject({ statusCode: 403 })
  expect(revoke).toHaveBeenCalledOnce()
})

test('EMP-004 stale directory, stale assignment and wrong-actor replay cannot alter authority', async () => {
  const { directory, workforce, proposal, bind } = await practice()
  const first = await workforce.save(bind, owner)
  await expect(workforce.save(proposal(linked, 0), owner)).rejects.toMatchObject({ statusCode: 409 })
  const draft = proposal(linked)
  await directory.save({
    operationId: randomUUID(), revision: 2, username: 'other', role: 'admin', password: randomUUID(), active: true,
  }, owner)
  await expect(workforce.save(draft, owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(workforce.save(bind, 'other')).rejects.toMatchObject({ statusCode: 409 })
  expect(await workforce.save(bind, owner)).toEqual(first)
  await directory.save({ operationId: randomUUID(), revision: 3, username: owner, active: false, role: 'admin' }, 'other')
  await expect(workforce.save(bind, owner)).rejects.toMatchObject({ statusCode: 403 })
  expect(await workforce.read()).toMatchObject({ revision: 1, employees: [] })
})

async function interruptAudit(dir: string, draft: WorkforceInput) {
  const client = new PGlite(dir)
  try {
    const db = drizzle(client)
    await installActivity(db, clock)
    await client.exec('ALTER TABLE operator_activity ADD CONSTRAINT block_insert CHECK (false) NOT VALID')
    const revoke = vi.fn()
    await expect(workforceStore(db, clock).save(draft, owner, revoke)).rejects.toThrow()
    expect(revoke).not.toHaveBeenCalled()
    await client.exec('ALTER TABLE operator_activity DROP CONSTRAINT block_insert')
  } finally { await client.close() }
}

test('EMP-004 failed activity rolls back duties and a valid approval survives restart exactly once', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'workforce-practice-'))
  onTestFinished(() => rm(dir, { recursive: true, force: true }))
  const original = await openStore(dir, clock)
  const { bind, proposal } = await prepare(original)
  const draft = proposal(linked)
  await original.workforce.save(bind, owner)
  await original.close()
  await interruptAudit(dir, draft)
  const store = await openStore(dir, clock)
  expect(await store.workforce.scope(chef)).toBeUndefined()
  const saved = await store.workforce.save(draft, owner)
  await store.close()
  const reopened = await openStore(dir, clock)
  onTestFinished(() => reopened.close())
  const revoke = vi.fn()
  expect(await reopened.workforce.save(draft, owner, revoke)).toEqual(saved)
  expect(revoke).not.toHaveBeenCalled()
  expect(await reopened.workforce.scope(chef)).toMatchObject({ review: ['bakery'] })
  expect((await reopened.activity.read({ search: draft.id })).events).toHaveLength(1)
}, 90_000)

test('EMP-004,005 queued writes recheck the session and the latest duties inside the transaction', async () => {
  const { workforce, proposal, bind, materials } = await practice()
  await workforce.save(bind, owner)
  await workforce.save(proposal(linked), owner)
  const input = { operationId: randomUUID(), kind: 'ingredient', name: 'Wheat flour', quantity: 100 } as const
  const receive = () => materials.receive(input, chef.username)
  const approval = { user: chef, duty: 'materialReceipt', current: () => true } as const
  await expect(asApproval({ ...approval, current: () => false }, receive)).rejects.toThrow('account changed')
  await workforce.save(proposal({ ...linked, duties: [] }, 2), owner)
  await expect(asApproval(approval, receive)).rejects.toThrow('not assigned')
  expect(await materials.totals()).toEqual([])
  await workforce.save(proposal(linked, 3), owner)
  await expect(asApproval(approval, receive)).resolves.toMatchObject(input)
})
