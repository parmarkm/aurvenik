import { randomUUID } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { OtpChange } from '../../../shared/otpSettings'
import { asOperator, withSessionCheck } from '../../operator'
import { createDirectory, directoryStore } from '../staffDirectory'
import { initializeOtpSettings, otpSettingsStore } from './index'
import { otpSecrets } from './secrets'

const owner = { username: 'owner', role: 'admin' } as const
const url = 'https://example.invalid/messages'
const token = 'practice-only-token'
const approved = { revision: 1, enabled: true, url, hasToken: true }
const rejected = { statusCode: 403 }

function enable(revision = 0) {
  return { operationId: randomUUID(), revision, enabled: true, url, token } as const
}

async function practice() {
  const client = new PGlite()
  onTestFinished(() => client.close())
  const db = drizzle(client)
  await db.execute(createDirectory)
  await initializeOtpSettings(db)
  const directory = directoryStore(db, () => new Date('2026-12-21T11:00:00Z'))
  await directory.seed([{ ...owner, verifier: '0'.repeat(32) + ':' + '0'.repeat(128) }])
  const secrets = otpSecrets()
  const issue = vi.spyOn(secrets, 'save')
  const remove = vi.spyOn(secrets, 'remove')
  const store = otpSettingsStore(db, secrets)
  const save = (input: OtpChange) => store.save(input, owner)
  return { client, directory, store, save, issue, remove, secrets }
}

test('OTP-03 · exact concurrent approvals allocate one key, reject stale and changed inputs and bind the author', async () => {
  const { client, directory, store, save, issue } = await practice()
  const other = { username: 'other', role: 'admin' } as const
  await directory.save({
    ...other, operationId: randomUUID(), revision: 1, password: randomUUID(), active: true,
  }, owner.username)
  expect(await store.current()).toEqual({ revision: 0, enabled: false, url: '' })
  const input = enable()
  expect(await Promise.all([save(input), save(input)])).toEqual([approved, approved])
  await expect(save({ ...input, token: 'new-key' })).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.save(input, other)).rejects.toMatchObject({ statusCode: 409 })
  await expect(save(enable())).rejects.toMatchObject({ statusCode: 409 })
  expect(issue).toHaveBeenCalledOnce()
  const records = await client.query('SELECT * FROM otp_settings_events')
  expect(records.rows).toMatchObject([{ actor: owner.username, revision: 1, enabled: true }])
  expect(JSON.stringify(records.rows)).not.toContain(token)
  expect(JSON.stringify(records.rows)).not.toContain(url)
  expect(JSON.stringify((await client.query('SELECT * FROM otp_settings')).rows)).not.toContain(token)
}, 60000)

test('OTP-02/04 · retain a token only for its exact gateway and clear it on disable even after a late replay', async () => {
  const { store, save, issue, remove } = await practice()
  const input = enable()
  await expect(save({ ...input, token: undefined })).rejects.toMatchObject({ statusCode: 400 })
  expect(await save(input)).toEqual(approved)
  const repeat = { ...enable(1), token: undefined }
  await expect(save({ ...repeat, url: url + '/new' })).rejects.toMatchObject({ statusCode: 400 })
  expect(await save(repeat)).toEqual({ ...approved, revision: 2 })
  expect(issue).toHaveBeenCalledOnce()
  expect(remove).not.toHaveBeenCalled()
  const stop = { operationId: randomUUID(), revision: 2, enabled: false } as const
  const disabled = { revision: 3, enabled: false, url: '', hasToken: false }
  expect(await save(stop)).toEqual(disabled)
  expect(await save(stop)).toEqual(disabled)
  expect(await save(input)).toEqual(disabled)
  await expect(save({ ...enable(3), token: undefined })).rejects.toMatchObject({ statusCode: 400 })
  expect(await store.current()).toEqual({ revision: 3, enabled: false, url: '' })
  expect(remove).toHaveBeenCalledExactlyOnceWith(await issue.mock.results[0].value)
}, 60000)

test('OTP-03 · rotated credentials survive a cleanup failure and unpublished credentials are discarded', async () => {
  const { client, store, save, issue, remove, secrets } = await practice()
  await save(enable())
  const replacement = { ...enable(1), token: 'replacement' }
  const previous = await store.current()
  await client.exec('ALTER TABLE otp_settings ADD CONSTRAINT interrupted CHECK (revision = 1)')
  await expect(save(replacement)).rejects.toMatchObject({ statusCode: 503 })
  expect(await store.current()).toEqual(previous)
  expect(remove).toHaveBeenCalledExactlyOnceWith(await issue.mock.results[1].value)
  await client.exec('ALTER TABLE otp_settings DROP CONSTRAINT interrupted')
  issue.mockRejectedValueOnce(new Error(replacement.token))
  await expect(save(replacement)).rejects.toMatchObject({
    statusCode: 503, message: expect.not.stringContaining(replacement.token),
  })
  expect(await store.current()).toEqual(previous)
  remove.mockRejectedValueOnce(new Error('Cleanup interrupted'))
  expect(await save(replacement)).toEqual({ ...approved, revision: 2 })
  expect(await store.current()).toMatchObject({ revision: 2, token: replacement.token })
  const missing = otpSettingsStore(drizzle(client), otpSecrets())
  expect(await missing.current()).toEqual({ revision: 2, enabled: true, url })
  await expect(missing.save({ ...enable(2), token: undefined }, owner)).rejects.toMatchObject({ statusCode: 503 })
  expect(await secrets.read(url, await issue.mock.results[3].value)).toBe(replacement.token)
}, 60000)

function wrapped<T>(run: (next: () => void) => void, operation: () => Promise<T>) {
  return new Promise<T>((resolve, reject) => run(() => { operation().then(resolve, reject) }))
}

test('OTP-01/03 · recheck the operator and current session before saving, committing and replaying', async () => {
  const { store, save, issue, remove } = await practice()
  const input = enable()
  const barista = { username: 'sam', role: 'cashier' } as const
  await expect(store.save(input, barista)).rejects.toMatchObject(rejected)
  await expect(store.save(input, { ...owner, role: 'cashier' })).rejects.toMatchObject(rejected)
  await expect(wrapped(next => asOperator('sam', next), () => save(input))).rejects.toMatchObject(rejected)
  expect(issue).not.toHaveBeenCalled()
  const switched = () => wrapped(next => withSessionCheck(() => !issue.mock.calls.length, next), () => save(input))
  await expect(switched()).rejects.toMatchObject(rejected)
  expect(remove).toHaveBeenCalledExactlyOnceWith(await issue.mock.results[0].value)
  expect(await store.current()).toEqual({ revision: 0, enabled: false, url: '' })
  expect(await save(input)).toEqual(approved)
  await expect(switched()).rejects.toMatchObject(rejected)
  expect(issue).toHaveBeenCalledTimes(2)
}, 60000)
