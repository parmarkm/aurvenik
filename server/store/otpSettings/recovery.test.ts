import { randomUUID } from 'node:crypto'
import { cp, mkdtemp, readdir, realpath, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { openStore } from '../index'
import { otpSecrets } from './secrets'

const owner = { role: 'admin', username: 'demo-owner' } as const
const url = 'https://example.invalid/otp'
const token = 'fictional-gateway-token'
const input = { enabled: true, url, token, revision: 0, operationId: randomUUID() } as const
const first = { revision: 1, enabled: true, url, hasToken: true }

function open(path: string, keyDirectory: string) {
  return openStore(path, undefined, false, otpSecrets(keyDirectory))
}

async function enroll(path: string, keys: string) {
  const store = await open(path, keys)
  try {
    await store.directory.setup({ operationId: randomUUID(), username: owner.username, password: randomUUID() })
    expect(await store.otpSettings.save(input, owner)).toEqual(first)
    expect(JSON.stringify(await store.settings.read())).not.toContain(url)
    expect(JSON.stringify(await store.settings.read())).not.toContain(token)
  } finally { await store.close() }
}

async function reopen(path: string, keys: string) {
  const store = await open(path, keys)
  try {
    expect(await store.otpSettings.current()).toEqual({ revision: 1, enabled: true, url, token })
    expect(await store.otpSettings.save(input, owner)).toEqual(first)
    const off = { enabled: false, revision: 1, operationId: randomUUID() } as const
    const disabled = await store.otpSettings.save(off, owner)
    expect(disabled).toEqual({ revision: 2, enabled: false, hasToken: false, url: '' })
    expect(await store.otpSettings.save(input, owner)).toEqual(disabled)
    expect(await readdir(keys)).toEqual([])
    const { events } = await store.activity.read({ search: 'Customer OTP settings' })
    expect(events).toMatchObject([
      { actor: owner.username, details: 'disabled · revision 2', links: [off.operationId] },
      { actor: owner.username, details: 'enabled · revision 1', links: [input.operationId] },
    ])
    expect(JSON.stringify(events)).not.toContain(token)
    expect(JSON.stringify(events)).not.toContain(url)
  } finally { await store.close() }
}

test('OTP-03/04 · restart and late retries preserve a single redacted activity, a DB-only restore has no secret', async () => {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'otp-restore-'))
  onTestFinished(() => rm(root, { recursive: true, force: true, maxRetries: 3 }))
  const path = join(root, 'counter'), keys = join(root, 'keys'), copy = join(root, 'copy')
  await enroll(path, keys)
  await cp(path, copy, { recursive: true })
  await reopen(path, keys)
  const disabled = await open(path, keys)
  try {
    expect(await disabled.otpSettings.current()).toEqual({ revision: 2, enabled: false, url: '' })
  } finally { await disabled.close() }
  const restored = await open(copy, join(root, 'other-keys'))
  try {
    expect(await restored.otpSettings.current()).toEqual({ revision: 1, enabled: true, url })
    expect(await restored.otpSettings.save(input, owner)).toEqual({ ...first, hasToken: false })
  } finally { await restored.close() }
}, 90000)
