import { createHash, randomUUID } from 'node:crypto'
import { chmod, lstat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { apiKeySchema, isLocalEndpoint } from '../../shared/settings'

function localOrigin(baseUrl: string) {
  if (!isLocalEndpoint(baseUrl)) throw new Error('Invalid local API address.')
  return new URL(baseUrl).origin
}

function keyPath(directory: string, origin: string) {
  return join(directory, createHash('sha256').update(origin).digest('hex'))
}

// Only a missing file permits trying the original installation's key.
async function readToken(path: string): Promise<string | undefined> {
  try {
    const file = await lstat(path)
    if (!file.isFile() || file.size > 8192) return ''
    return await readFile(path, 'utf8')
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? undefined : ''
  }
}

async function privateDirectory(path: string) {
  await mkdir(path, { recursive: true, mode: 0o700 })
  if (!(await lstat(path)).isDirectory()) throw new Error('Invalid key directory.')
  if (process.platform !== 'win32') await chmod(path, 0o700)
}

async function replaceToken(path: string, token: string) {
  const temporary = path + '.' + randomUUID()
  try {
    await writeFile(temporary, token, { flag: 'wx', mode: 0o600 })
    await rename(temporary, path)
  } catch {
    await unlink(temporary).catch(() => undefined)
    throw new Error('Could not save the API key.')
  }
}

export function createCredentials(home = homedir()) {
  const directory = join(home, '.config', 'aurvenik', 'ai-keys')
  const legacy = join(home, '.config', 'ai-stack', 'lan-litellm-key')
  async function read(baseUrl: string) {
    const origin = localOrigin(baseUrl)
    let token = await readToken(keyPath(directory, origin))
    if (token === undefined && origin === 'http://127.0.0.1:4000') token = await readToken(legacy)
    return apiKeySchema.safeParse(token).data
  }
  async function save(baseUrl: string, key: string) {
    const origin = localOrigin(baseUrl)
    const token = apiKeySchema.safeParse(key)
    if (!token.success) throw new Error('Invalid API key.')
    try {
      await privateDirectory(directory)
      await replaceToken(keyPath(directory, origin), token.data)
    } catch {
      throw new Error('Could not save the API key on this computer.')
    }
  }
  return { read, save }
}

export type Credentials = ReturnType<typeof createCredentials>
