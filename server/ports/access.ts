import type { Directory, DirectoryInput } from '../../shared/directory'
import type { StaffIdentity } from '../../shared/staff'
import type { OwnerSetup, StaffAccount } from '../staff-config'

// Preserve the original access audit result for existing DirectoryStore callers.
type AuditResult = {
  rows: Record<string, unknown>[]
  fields: { name: string; dataTypeID: number }[]
  affectedRows?: number
  command?: string
  rowCount?: number
  blob?: Blob
}

export interface StaffDirectory {
  setup(owner: OwnerSetup): Promise<Directory>
  access: {
    signIn(account: StaffAccount, previous?: StaffIdentity): Promise<boolean>
    denied(user: StaffIdentity, method: string, route: string): Promise<AuditResult>
    signOut(user: StaffIdentity): Promise<AuditResult>
  }
  read(): Promise<Directory>
  account(username: string): Promise<StaffAccount | undefined>
  seed(accounts: StaffAccount[]): Promise<Directory>
  save(input: DirectoryInput, actor: string, onCommitted?: () => void): Promise<Directory>
}
