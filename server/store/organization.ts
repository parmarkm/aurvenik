import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { booksStore, createBooks } from './books'
import { createDocuments } from './profileDocuments'
import { createProfile, profileStore } from './profile'
import { mappingStore } from './mapping'
import { companyStore, createCompany } from './company'
import { createBrands, tradingBrandStore } from './tradingBrand'
import { createRegistrations, registrationStore } from './registrations'
import { createSites, siteStore } from './sites'

export async function initializeOrganization(db: PgliteDatabase) {
  await db.execute(createCompany)
  await db.execute(createBooks)
  await db.execute(createProfile)
  await db.execute(createDocuments)
  await db.execute(createBrands)
  await db.execute(createSites)
  await db.execute(createRegistrations)
}

export function companyServices(db: PgliteDatabase, clock: () => Date) {
  return {
    ...companyStore(db, clock),
    ...profileStore(db, clock),
    ...tradingBrandStore(db, clock),
    ...siteStore(db, clock),
    ...registrationStore(db, clock),
    ...mappingStore(db),
  }
}

// Compatibility for installations using the original combined factory.
export function organizationStore(db: PgliteDatabase, clock: () => Date) {
  return { ...companyServices(db, clock), ...booksStore(db, clock) }
}
