import type { Fields, ProfileInput, ProfileRecord } from '../../shared/profile'
import { CompanyError } from './company'

function sameAccount(a: Fields, b: Fields) {
  return a.ifsc.toUpperCase() === b.ifsc.toUpperCase() && a.number.toUpperCase() === b.number.toUpperCase()
}

export function checkBank(records: ProfileRecord[], { recordId, values }: ProfileInput) {
  const existing = records.find(row => row.recordId === recordId)
  if (existing && !sameAccount(existing.values, values)) {
    throw new CompanyError('Keep the saved IFSC and account number. Add a separate account for new bank details.', 400)
  }
  const others = records.filter(row => row.recordId !== recordId)
  if (others.some(row => sameAccount(row.values, values))) {
    throw new CompanyError('This bank account is already recorded. Edit the existing account.', 400)
  }
  for (const use of ['collection', 'payment']) {
    if (values[use] === 'yes' && others.some(row => row.values[use] === 'yes')) {
      throw new CompanyError(`Clear the previous ${use} default before selecting a new account.`, 400)
    }
  }
}
