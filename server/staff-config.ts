import { readFile, stat } from 'node:fs/promises'
import { z } from 'zod'
import { directoryUsername } from '../shared/directory'
import { staffRoles } from '../shared/staff'

export const credentialsSchema = z.strictObject({
  username: z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,47}$/),
  password: z.string().min(12).max(256),
})
export const ownerSetupSchema = credentialsSchema.extend({
  operationId: z.uuid(),
  username: directoryUsername,
})
export type OwnerSetup = z.infer<typeof ownerSetupSchema>
const account = credentialsSchema.omit({ password: true }).extend({
  role: z.enum(staffRoles),
  verifier: z.string().regex(/^[a-f0-9]{32}:[a-f0-9]{128}$/),
})
export const accountsSchema = z.array(account).min(1).max(100)
  .refine(list => new Set(list.map(item => item.username)).size === list.length)
  .refine(list => list.some(item => item.role === 'admin'))

export type StaffAccount = z.infer<typeof account>

export async function readStaffAccounts(path: string) {
  const info = await stat(path)
  if (!info.isFile() || info.size > 64 * 1024 || (process.platform !== 'win32' && (info.mode & 0o077))) {
    throw new Error('Use a private staff accounts file with mode 600.')
  }
  return accountsSchema.parse(JSON.parse(await readFile(path, 'utf8')))
}
