import { randomUUID } from 'node:crypto'
import type { openStore } from '../server/store'
import type { Customer, CustomerDraft, CustomerInput, CustomerLookup } from '../shared/customers'

type Store = Awaited<ReturnType<typeof openStore>>
export const customerOwner = { username: 'fixture-owner', role: 'admin' } as const
export const customerClock = () => new Date('2026-12-21T09:30:00Z')

export async function setupCustomers(store: Store) {
  const password = randomUUID()
  await store.directory.setup({ operationId: randomUUID(), username: customerOwner.username, password })
  const company = await store.company.create({
    id: randomUUID(), expected: null, legalName: 'Example Foods Private Limited', companyType: 'private-limited',
  }, customerOwner.username)
  return { password, company }
}

export function customerInput(overrides: Partial<CustomerDraft> = {}): CustomerInput {
  const profile = { name: 'Example Visitor', phone: '+919876543210', contact: false, campaign: false, ...overrides }
  return { operationId: randomUUID(), id: randomUUID(), revision: 0, consent: true, profile }
}

export function editCustomer(customer: Customer, overrides: Partial<CustomerDraft>): CustomerInput {
  const { id, revision, profile } = customer
  return { operationId: randomUUID(), id, revision, consent: true, profile: { ...profile, ...overrides } }
}

export function customerLookup(customer: Customer): CustomerLookup {
  return { phone: customer.profile.phone, consent: true }
}
