import { createHash, randomUUID } from 'node:crypto'
import { constants, type Stats } from 'node:fs'
import { chmod, lstat, mkdir, open, unlink } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { gatewayToken, gatewayUrl } from '../../../shared/otpSettings'
import type { OtpSecrets } from '../../ports/otpSettings'

export function otpKeyDirectory() {
  return join(homedir(), '.config', 'aurvenik', 'otp-keys')
}

const slot = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

// A misplaced file or edited endpoint must never redirect a saved credential.
function encode(id: string, url: string, token: string) {
  const binding = createHash('sha256').update(id).update('\n').update(url).update('\n').update(token).digest('hex')
  return binding + '\n' + token
}

function missing(error: unknown) {
  return (error as NodeJS.ErrnoException)?.code === 'ENOENT'
}

// Refuse linked directories before creating or accessing a credential slot.
async function checkPath(path: string) {
  for (let part = path; part !== dirname(part); part = dirname(part)) {
    const stats = await lstat(part).catch(error => {
      if (!missing(error)) throw error
    })
    if (stats && !stats.isDirectory()) throw new Error('Invalid credential directory.')
  }
}

function owned(stats: Stats) {
  return !process.getuid || stats.uid === process.getuid()
}

async function ensureDirectory(path: string, create = false) {
  if (resolve(path) !== path || path === dirname(path)) throw new Error('Invalid credential path.')
  await checkPath(path)
  if (create) await mkdir(path, { recursive: true, mode: 0o700 })
  const info = await lstat(path)
  if (!info.isDirectory() || !owned(info)) throw new Error('Invalid credential directory.')
  if (process.platform !== 'win32' && info.mode & 0o077) {
    if (!create) throw new Error('Credential directory is not private.')
    await chmod(path, 0o700)
  }
}

async function writeSlot(directory: string, id: string, data: string) {
  await ensureDirectory(directory, true)
  const path = join(directory, id)
  const file = await open(path, 'wx', 0o600)
  try {
    try {
      await file.writeFile(data)
      await file.sync()
    } finally {
      await file.close()
    }
  } catch (error) {
    await unlink(path).catch(() => undefined)
    throw error
  }
}

async function readSlot(directory: string, id: string) {
  await ensureDirectory(directory)
  const path = join(directory, id)
  if (!(await lstat(path)).isFile()) return
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const info = await file.stat()
    if (!info.isFile() || !owned(info) || info.nlink !== 1 || info.size > 8192) return
    if (process.platform !== 'win32' && info.mode & 0o077) return
    return await file.readFile('utf8')
  } finally {
    await file.close()
  }
}

async function removeSlot(directory: string, id: string) {
  try {
    await ensureDirectory(directory)
    await unlink(join(directory, id))
  } catch (error) {
    if (!missing(error)) throw new Error('Could not remove the previous gateway token.')
  }
}

export function otpSecrets(directory?: string): OtpSecrets {
  const memory = new Map<string, string>()
  return {
    async save(url, token) {
      if (!gatewayUrl.safeParse(url).success || !gatewayToken.safeParse(token).success) throw new Error('Invalid gateway credentials.')
      const id = randomUUID()
      const data = encode(id, url, token)
      if (directory === undefined) memory.set(id, data)
      else await writeSlot(directory, id, data).catch(() => { throw new Error('Could not save the gateway token.') })
      return id
    },
    async read(url, id) {
      if (!slot.test(id)) return
      const data = directory === undefined ? memory.get(id) : await readSlot(directory, id).catch(() => undefined)
      if (!data) return
      const token = data.slice(65)
      if (gatewayToken.safeParse(token).success && encode(id, url, token) === data) return token
    },
    async remove(id) {
      if (!slot.test(id)) return
      if (directory === undefined) memory.delete(id)
      else await removeSlot(directory, id)
    },
  }
}
