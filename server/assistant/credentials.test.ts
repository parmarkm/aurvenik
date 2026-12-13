import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { createCredentials } from './credentials'

const address = 'http://127.0.0.1:4000'
const otherOrigins = ['https://127.0.0.1:4000', 'http://localhost:4000', 'http://127.0.0.1:4001']
const filename = createHash('sha256').update(address).digest('hex')

async function setup() {
  const home = await mkdtemp(join(tmpdir(), 'aurvenik-credentials-'))
  onTestFinished(() => rm(home, { recursive: true, force: true }))
  const folder = join(home, '.config', 'aurvenik', 'ai-keys')
  const legacy = join(home, '.config', 'ai-stack', 'lan-litellm-key')
  const key = join(folder, filename)
  return { home, folder, legacy, key, ...createCredentials(home) }
}

it('allows the original key only for the original origin and reads rotations', async () => {
  const { read, legacy, folder } = await setup()
  expect(await read(address)).toBeUndefined()
  await mkdir(dirname(legacy), { recursive: true })
  await writeFile(legacy, 'first\n')
  expect(await read(address)).toBe('first')
  for (const other of otherOrigins) expect(await read(other)).toBeUndefined()
  await writeFile(legacy, 'second\r\n')
  expect(await read(address)).toBe('second')
  await expect(stat(folder)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('atomically saves one private file per canonical origin across restarts', async () => {
  const { save, folder, key, home } = await setup()
  await mkdir(folder, { recursive: true, mode: 0o755 })
  await Promise.all([save(address, 'token'), save(address + '/', 'token')])
  expect(await readdir(folder)).toEqual([filename])
  if (process.platform !== 'win32') {
    expect((await stat(folder)).mode & 0o777).toBe(0o700)
    expect((await stat(key)).mode & 0o777).toBe(0o600)
  }
  const restored = createCredentials(home)
  expect(await restored.read(address)).toBe('token')
  for (const other of otherOrigins) expect(await restored.read(other)).toBeUndefined()
  await save(address, 'changed')
  expect(await restored.read(address)).toBe('changed')
  expect(await readdir(folder)).toEqual([filename])
})

it('replaces the original key only for the counter and never overwrites the original file', async () => {
  const { save, read, legacy, key } = await setup()
  await mkdir(dirname(legacy), { recursive: true })
  await writeFile(legacy, 'original')
  await save(address, 'replacement')
  expect(await read(address)).toBe('replacement')
  expect(await readFile(legacy, 'utf8')).toBe('original')
  await writeFile(key, 'invalid\nfile')
  expect(await read(address)).toBeUndefined()
})

it('rejects invalid tokens without damaging a saved key', async () => {
  const { save, read } = await setup()
  await save(address, 'good')
  for (const invalid of [' ', 'two\nlines', 'too long', 'a'.repeat(4097)]) {
    await expect(save(address, invalid)).rejects.toThrow(/^Invalid API key\.$/)
    expect(await read(address)).toBe('good')
  }
})

it('refuses URL credentials, paths and external origins before touching the disk', async () => {
  const { save, read, home } = await setup()
  for (const url of ['https://example.com', 'http://user:token@localhost', address + '/other', 'file:///tmp']) {
    await expect(save(url, 'key')).rejects.toThrow(/^Invalid local API address\.$/)
    await expect(read(url)).rejects.toThrow(/^Invalid local API address\.$/)
  }
  expect(await readdir(home)).toEqual([])
})

it('cleans up failed writes and redacts filesystem details', async () => {
  const { save, key, folder } = await setup()
  await mkdir(key, { recursive: true })
  await expect(save(address, 'private')).rejects.toThrow(/^Could not save the API key on this computer\.$/)
  expect(await readdir(folder)).toEqual([filename])
})
