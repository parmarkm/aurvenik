import type { PgliteDatabase } from 'drizzle-orm/pglite'
import { companyStore, createCompany } from './company'
import { createBrands, tradingBrandStore } from './tradingBrand'
import { createSites, siteStore } from './sites'

export async function initializeOrganization(db: PgliteDatabase) {
  await db.execute(createCompany)
  await db.execute(createBrands)
  await db.execute(createSites)
}

export function organizationStore(db: PgliteDatabase, clock: () => Date) {
  return {
    ...companyStore(db, clock),
    ...tradingBrandStore(db, clock),
    ...siteStore(db, clock),
  }
}
