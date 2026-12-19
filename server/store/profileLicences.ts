import type { PgliteDatabase } from 'drizzle-orm/pglite'
import type { Fields, ProfileInput, ProfileRecord } from '../../shared/profile'
import { CompanyError } from './company'
import { readSites } from './sites'

function normalized(value = '') {
  return value.normalize('NFKC').replace(/\s+/gu, ' ').toUpperCase()
}

function sameLicence(a: Fields, b: Fields) {
  return a.siteId === b.siteId && a.kind === b.kind && normalized(a.number) === normalized(b.number)
    && (a.kind !== 'Other' || normalized(a.other) === normalized(b.other))
}

export async function checkLicence(tx: Pick<PgliteDatabase, 'select'>, records: ProfileRecord[], input: ProfileInput) {
  const { siteId } = input.values
  if (siteId && !(await readSites(tx)).some(site => site.id === siteId && site.companyId === input.companyId)) {
    throw new CompanyError('Choose an operating site recorded for this company.', 400)
  }
  if (records.some(row => row.recordId !== input.recordId && sameLicence(row.values, input.values))) {
    throw new CompanyError('This registration is already on file for that scope. Edit the saved entry to renew it.', 409)
  }
}
