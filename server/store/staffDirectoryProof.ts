import { createHash, randomBytes, scrypt } from 'node:crypto'
import { promisify } from 'node:util'
import type { DirectoryInput } from '../../shared/directory'

const derive = promisify(scrypt)

export function fingerprint(data: unknown) {
  return createHash('sha256').update(JSON.stringify(data)).digest('hex')
}

// Fingerprint the salted verifier, never a fast digest of the password.
// Replays must match the exact original request even after a later password reset.
export async function directoryProof(input: DirectoryInput, previousSalt?: string | null) {
  const { username, role, active, revision, password } = input
  if (password === undefined) return { fingerprint: fingerprint([revision, username, role, active]) }
  const salt = previousSalt ?? randomBytes(16).toString('hex')
  const hash = await derive(password, Buffer.from(salt, 'hex'), 64) as Buffer
  const verifier = salt + ':' + hash.toString('hex')
  return { salt, verifier, fingerprint: fingerprint([revision, username, role, active, verifier]) }
}
