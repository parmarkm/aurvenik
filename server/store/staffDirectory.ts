import { write } from './activity/context'
import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import {
  activeStaffLimit, DirectoryError, directoryInputSchema, directoryUsername,
  type Directory, type DirectoryAccount, type DirectoryInput,
} from '../../shared/directory'
import { hasStaffPermission } from '../../shared/staff'
import { accountsSchema, type StaffAccount } from '../staff-config'
import { requiresClosingAccess } from './closing'
import { directoryProof, fingerprint } from './staffDirectoryProof'
import { credentials, events, readAccount, readDirectory } from './staffDirectoryRows'

export { createDirectory } from './staffDirectoryRows'

type Transaction = Pick<PgliteDatabase, 'select' | 'insert' | 'update'>
type Event = typeof events.$inferSelect
type Clock = () => Date

function authorize(current: Directory, actor: string, prior?: Event) {
  if (actor === 'local-demo' && (!current.revision || prior?.actor === actor)) return
  if (!current.accounts.some(item => item.username === actor && item.active && item.role === 'admin')) {
    throw new DirectoryError('An active administrator must confirm this change.', 403)
  }
}

function checkUpdate(current: Directory, input: DirectoryInput, actor: string, existing?: DirectoryAccount) {
  if (input.revision !== current.revision) throw new DirectoryError('Staff access changed. Refresh and review the current roles.', 409)
  if (!current.revision && (!input.active || input.role !== 'admin')) {
    throw new DirectoryError('Create an active administrator first.', 400)
  }
  if (actor === input.username && (!input.active || input.role !== 'admin')) {
    throw new DirectoryError('You cannot remove your own administrator access.', 409)
  }
  if (!existing && (!input.password || !input.active)) {
    throw new DirectoryError('Create an active account with a password of at least 12 characters.', 400)
  }
  if (input.active && !existing?.active && current.accounts.filter(item => item.active).length >= activeStaffLimit) {
    throw new DirectoryError('Three accounts are already active. Disable another account first.', 409)
  }
}

function changeAccount(current: Directory, input: DirectoryInput, existing?: DirectoryAccount): Directory {
  const { username, role, active } = input
  const entry = { username, role, active }
  const accounts = existing
    ? current.accounts.map(item => item.username === username ? entry : item)
    : [...current.accounts, entry]
  return { revision: current.revision + 1, accounts }
}

async function storeAccess(tx: Transaction, input: DirectoryInput, existing?: DirectoryAccount, verifier?: string) {
  const { username, role, active } = input
  if (existing && hasStaffPermission(existing.role, 'counter') && (!active || !hasStaffPermission(role, 'counter'))) {
    if (await requiresClosingAccess(tx, username)) {
      throw new DirectoryError('Choose another second signer and finish any pending sign-offs before removing counter access.', 409)
    }
  }
  if (existing) {
    await tx.update(credentials).set({ role, active, verifier }).where(eq(credentials.username, username))
  } else {
    if (!verifier) throw new DirectoryError('A password is required.', 400)
    await tx.insert(credentials).values({ username, role, active, verifier })
  }
}

async function save(tx: Transaction, input: DirectoryInput, actor: string, clock: Clock) {
  const current = await readDirectory(tx)
  const [prior] = await tx.select().from(events).where(eq(events.operationId, input.operationId))
  authorize(current, actor, prior)
  if (prior) {
    if (prior.actor !== actor || prior.fingerprint !== (await directoryProof(input, prior.salt)).fingerprint) {
      throw new DirectoryError('This staff change ID has already been used.', 409)
    }
    return { result: prior.result, committed: false }
  }
  const existing = current.accounts.find(item => item.username === input.username)
  checkUpdate(current, input, actor, existing)
  const result = changeAccount(current, input, existing)
  const proof = await directoryProof(input)
  await storeAccess(tx, input, existing, proof.verifier)
  await tx.insert(events).values({
    operationId: input.operationId, revision: result.revision, actor, outlet: 'local', subject: input.username,
    action: !existing ? 'create' : input.password ? 'update-with-password' : 'update-access',
    changedAt: clock().toISOString(), fingerprint: proof.fingerprint, salt: proof.salt, result,
  })
  return { result, committed: true }
}

async function seed(tx: Transaction, accounts: StaffAccount[], clock: Clock) {
  const existing = await readDirectory(tx)
  if (existing.revision) return existing
  const parsed = accountsSchema.safeParse(accounts)
  if (!parsed.success || parsed.data.length > activeStaffLimit || parsed.data.some(item => !directoryUsername.safeParse(item.username).success)) {
    throw new DirectoryError('Import up to three valid staff accounts with an administrator. The username local-demo is reserved.', 400)
  }
  const result = { revision: 1, accounts: parsed.data.map(({ username, role }) => ({ username, role, active: true })) }
  await tx.insert(credentials).values(parsed.data.map(item => ({ ...item, active: true })))
  await tx.insert(events).values({
    operationId: randomUUID(), revision: result.revision, actor: 'local-demo', outlet: 'local', subject: 'directory',
    action: 'import-staff-file', changedAt: clock().toISOString(), fingerprint: fingerprint(parsed.data), result,
  })
  return result
}

export function directoryStore(db: PgliteDatabase, clock: Clock) {
  return {
    read: () => readDirectory(db),
    account: (username: string) => readAccount(db, username),
    seed: (accounts: StaffAccount[]) => write(db, tx => seed(tx, accounts, clock)),
    save: async (input: DirectoryInput, actor: string, onCommitted?: () => void) => {
      const parsed = directoryInputSchema.safeParse(input)
      if (!parsed.success) throw new DirectoryError('Check the username, role and password.', 400)
      // PGlite serializes authorization, credential writes and the audit on the same connection.
      const { result, committed } = await write(db, tx => save(tx, parsed.data, actor, clock))
      if (committed) onCommitted?.()
      return result
    },
  }
}
