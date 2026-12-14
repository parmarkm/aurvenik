import { z } from 'zod'
import { staffRoles, type StaffIdentity } from './staff'

export const activeStaffLimit = 3
export const directoryUsername = z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,47}$/)
  .refine(name => name !== 'local-demo', 'Choose a different username.')

export const directoryInputSchema = z.strictObject({
  operationId: z.uuid(),
  revision: z.int().min(0),
  username: directoryUsername,
  role: z.enum(staffRoles),
  active: z.boolean(),
  password: z.string().min(12).max(256).optional(),
})
export type DirectoryInput = z.infer<typeof directoryInputSchema>
export type DirectoryAccount = StaffIdentity & { active: boolean }
export type Directory = { revision: number; accounts: DirectoryAccount[] }

export class DirectoryError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409) {
    super(message)
  }
}
