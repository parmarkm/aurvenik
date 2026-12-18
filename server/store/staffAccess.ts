import { sql } from 'drizzle-orm'
import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { StaffIdentity } from '../../shared/staff'
import type { StaffAccount } from '../staff-config'
import { write } from './activity/context'
import { readAccount } from './staffDirectoryRows'

function describe({ username, role }: StaffIdentity) {
  return username + ' (' + role + ')'
}

type AccessAction = 'Signed in' | 'Switched account' | 'Signed out'

export function accessEntry(action: AccessAction, user: StaffIdentity, previous?: StaffIdentity) {
  const details = previous ? describe(previous) + ' → ' + describe(user) : describe(user)
  return sql`SELECT record_activity(${action}, ${details},
    ARRAY[${user.username}, ${previous?.username ?? null}]::text[], ${user.username})`
}

export function accessLog(db: PgliteDatabase) {
  return {
    signIn: (account: StaffAccount, previous?: StaffIdentity) => write(db, async tx => {
      // The password check runs outside the database queue. Reject a reset or role change during it.
      const current = await readAccount(tx, account.username)
      if (current?.verifier !== account.verifier || current.role !== account.role) return false
      await tx.execute(accessEntry(previous ? 'Switched account' : 'Signed in', account, previous))
      return true
    }),
    denied: (user: StaffIdentity, method: string, route: string) => {
      // Keep only the registered route. User input, URLs with parameters and credentials stay private.
      const details = describe(user) + ' · ' + method + ' ' + route
      return write(db, tx => tx.execute(sql`SELECT record_activity('Access denied', ${details},
        ARRAY[${user.username}]::text[], ${user.username})`))
    },
    signOut: (user: StaffIdentity) => write(db, tx => tx.execute(accessEntry('Signed out', user))),
  }
}
