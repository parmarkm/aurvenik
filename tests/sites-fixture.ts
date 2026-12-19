import { randomUUID } from 'node:crypto'
import type { openStore } from '../server/store'
import { legalName } from './company-fixture'

type Store = Awaited<ReturnType<typeof openStore>>

export async function prepareSites(store: Store) {
  const actor = 'fixture-owner'
  const company = await store.company.create({
    id: randomUUID(), expected: null, legalName, companyType: 'private-limited',
  }, actor)
  await store.company.linkBrand({ id: randomUUID(), companyId: company.id, name: 'Aurvenik' }, actor)
  const premises = { companyId: company.id, stateCode: '27' }
  const bakery = await store.company.addSite({
    ...premises, id: randomUUID(), code: 'BAK', location: 'Basement', activities: ['bakery'],
  }, actor)
  const cafe = await store.company.addSite({
    ...premises, id: randomUUID(), code: 'CAF', location: 'Ground floor', activities: ['cafe', 'retail'],
  }, actor)
  return { company, bakery, cafe }
}
