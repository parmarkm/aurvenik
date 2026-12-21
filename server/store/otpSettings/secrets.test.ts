import { randomUUID } from 'node:crypto'
import { chmod, copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'
import { otpKeyDirectory, otpSecrets } from './secrets'

const endpoint = 'https://sms.example.test/api/send'
const token = 'fictional-otp-key'

async function temporary() {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'aurvenik-otp-'))
  onTestFinished(() => rm(root, { recursive: true, force: true }))
  const directory = join(root, 'otp-keys')
  return { root, directory, keys: otpSecrets(directory) }
}

test('OTP-03 · in-memory counters keep separate endpoint-specific tokens', async () => {
  expect(otpKeyDirectory()).toBe(join(homedir(), '.config', 'aurvenik', 'otp-keys'))
  const keys = otpSecrets()
  const id = await keys.save(endpoint, token)
  expect(await keys.read(endpoint, id)).toBe(token)
  expect(await otpSecrets().read(endpoint, id)).toBeUndefined()
  expect(await keys.read(endpoint + '/', id)).toBeUndefined()
  await keys.remove(id)
  expect(await keys.read(endpoint, id)).toBeUndefined()
})

test('OTP-03 · token rotation creates immutable slots, preserves exact destination and survives restart', async () => {
  const { directory, keys } = await temporary()
  await mkdir(directory, { mode: 0o755 })
  const [old, current] = await Promise.all([keys.save(endpoint, token), keys.save(endpoint, 'replacement')])
  expect(old).not.toBe(current)
  expect((await readdir(directory)).sort()).toEqual([old, current].sort())
  const file = join(directory, current)
  expect(await readFile(file, 'utf8')).not.toContain('sms.example.test')
  if (process.platform !== 'win32') {
    expect((await stat(directory)).mode & 0o777).toBe(0o700)
    expect((await stat(file)).mode & 0o777).toBe(0o600)
  }
  const restored = otpSecrets(directory)
  expect(await restored.read(endpoint, old)).toBe(token)
  expect(await restored.read(endpoint + '/other', current)).toBeUndefined()
  await restored.remove(old)
  await restored.remove(old)
  expect(await keys.read(endpoint, old)).toBeUndefined()
  expect(await keys.read(endpoint, current)).toBe('replacement')
})

test('OTP-03 · invalid input, corrupt data and a mismatched slot all fail closed', async () => {
  const { directory, keys } = await temporary()
  await expect(keys.save(endpoint, 'bad\nkey')).rejects.toThrow(/^Invalid gateway credentials\.$/)
  await expect(keys.save('http://example.test', token)).rejects.toThrow(/^Invalid gateway credentials\.$/)
  const id = await keys.save(endpoint, token)
  const file = join(directory, id)
  const wrong = randomUUID()
  await copyFile(file, join(directory, wrong))
  expect(await keys.read(endpoint, wrong)).toBeUndefined()
  for (const bad of [token, 'X'.repeat(8193), (await readFile(file, 'utf8')) + 'x']) {
    await writeFile(file, bad)
    expect(await keys.read(endpoint, id)).toBeUndefined()
  }
})

test('OTP-03 · malformed slot identifiers cannot read or remove unrelated files', async () => {
  const { root, keys } = await temporary()
  const id = await keys.save(endpoint, token)
  const unrelated = join(root, id)
  await writeFile(unrelated, 'outside')
  for (const invalid of ['../' + id, '..\\' + id, unrelated, '.', '', id + '/..']) {
    expect(await keys.read(endpoint, invalid)).toBeUndefined()
    await keys.remove(invalid)
  }
  expect(await readFile(unrelated, 'utf8')).toBe('outside')
  expect(await keys.read(endpoint, id)).toBe(token)
})

test.skipIf(process.platform === 'win32')('OTP-03 · symlink directories cannot redirect credential operations', async () => {
  const { root, directory, keys } = await temporary()
  const alias = join(root, 'alias')
  const id = await keys.save(endpoint, token)
  await symlink(directory, alias)
  for (const path of [alias, alias + '/', join(alias, 'child')]) {
    const redirected = otpSecrets(path)
    await expect(redirected.save(endpoint, token)).rejects.toThrow(/^Could not save the gateway token\.$/)
    expect(await redirected.read(endpoint, id)).toBeUndefined()
    await expect(redirected.remove(id)).rejects.toThrow(/^Could not remove the previous gateway token\.$/)
  }
  expect(await readdir(directory)).toEqual([id])
  expect(await keys.read(endpoint, id)).toBe(token)
})

test.skipIf(process.platform === 'win32')('OTP-03 · reject exposed credentials and linked files', async () => {
  const { root, directory, keys } = await temporary()
  const id = await keys.save(endpoint, token)
  const file = join(directory, id)
  await chmod(directory, 0o755)
  expect(await keys.read(endpoint, id)).toBeUndefined()
  await chmod(directory, 0o700)
  await chmod(file, 0o644)
  expect(await keys.read(endpoint, id)).toBeUndefined()
  const outside = join(root, id)
  await copyFile(file, outside)
  await chmod(outside, 0o600)
  await keys.remove(id)
  await symlink(outside, file)
  expect(await keys.read(endpoint, id)).toBeUndefined()
  await keys.remove(id)
  expect(await readFile(outside, 'utf8')).toContain(token)
})
