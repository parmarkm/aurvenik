import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Directory } from '../../shared/directory'
import type { Fields, ProfileInput, ProfileRecord } from '../../shared/profile'
import { CompanyError } from './company'
import { readDirectory } from './staffDirectoryRows'

function overlaps(a: Fields, b: Fields) {
  return a.din === b.din && (!a.resigned || b.from < a.resigned) && (!b.resigned || a.from < b.resigned)
}

function checkTerm(records: ProfileRecord[], { recordId, values }: ProfileInput) {
  const existing = records.find(row => row.recordId === recordId)?.values
  if (existing && (values.din !== existing.din || values.from !== existing.from)) {
    throw new CompanyError('Keep the confirmed DIN and appointment date. Add a new term for a reappointment.', 409)
  }
  if (records.some(row => row.recordId !== recordId && overlaps(values, row.values))) {
    throw new CompanyError('This DIN already has an appointment during that period.', 409)
  }
  return existing
}

export async function checkDirector(
  tx: Pick<PgliteDatabase, 'select'>, records: ProfileRecord[], input: ProfileInput, external?: Directory,
) {
  const existing = checkTerm(records, input)
  const username = input.values.staff
  // Preserve an existing historical link even after that account is disabled.
  if (!username || existing?.staff === username) return
  const directory = external ?? await readDirectory(tx)
  if (!directory.accounts.some(account => account.active && account.username === username)) {
    throw new CompanyError('Choose an active staff username or leave it blank.', 400)
  }
}
