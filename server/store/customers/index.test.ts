import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { Customer, CustomerInput } from '../../../shared/customers'
import {
  customerClock, customerInput, customerLookup, customerOwner as owner, editCustomer, setupCustomers,
} from '../../../tests/customerFixture'
import { openStore } from '../index'

async function setup() {
  const store = await openStore(undefined, customerClock)
  onTestFinished(() => store.close())
  const { company } = await setupCustomers(store)
  const save = (input: CustomerInput) => store.customers.save(input, owner)
  const find = (phone: string) => store.customers.lookup({ phone, consent: true }, owner)
  return { store, company, save, find }
}

function proof({ id, revision }: Customer) {
  return { id, revision, challengeId: randomUUID(), operationId: randomUUID(), verifiedAt: customerClock().toISOString() }
}

test('CUS-01,02 · exact consenting lookup, normalized approval replay and redacted audit', async () => {
  const { store, company, save, find } = await setup()
  const input = customerInput({ email: 'private@example.test', birthday: '02-29', phone: '98765 43210' })
  const normalized = { ...input, profile: { ...input.profile, phone: '+919876543210' } }
  expect(await find(input.profile.phone)).toEqual({ customer: null, orders: [] })
  const [first, retry] = await Promise.all([save(input), save(normalized)])
  expect(first).toEqual(retry)
  expect(first).toMatchObject({
    id: input.id, companyId: company.id, actor: owner.username, at: customerClock().toISOString(),
    revision: 1, profile: normalized.profile,
  })
  expect(await find('9876543210')).toEqual({ customer: first, orders: [] })
  await expect(save({ ...normalized, profile: { ...input.profile, name: 'Different' } })).rejects.toMatchObject({ statusCode: 409 })
  await expect(save(customerInput())).rejects.toMatchObject({ statusCode: 409 })
  await expect(find('98765')).rejects.toMatchObject({ statusCode: 400 })
  const { events } = await store.activity.read({ search: input.operationId })
  expect(events).toMatchObject([{ actor: owner.username, action: 'Customer record', details: 'create · revision 1' }])
  expect(JSON.stringify(events)).not.toMatch(/98765|Example Visitor|private@example|02-29/)
  expect(JSON.stringify(events)).not.toContain(first.id)
}, 30000)

test('CUS-02,03 · one winner for concurrent registration, no discovery of superseded numbers', async () => {
  const { save, find } = await setup()
  const input = customerInput()
  const results = await Promise.allSettled([save(input), save(customerInput({ phone: '98765-43210' }))])
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } })
  const first = (await find(input.profile.phone)).customer!
  const moved = await save(editCustomer(first, { phone: '+14155550146' }))
  expect(await find(first.profile.phone)).toEqual({ customer: null, orders: [] })
  expect(await find('+1 (415) 555-0146')).toEqual({ customer: moved, orders: [] })
  const replacement = await save(customerInput({ name: 'Next Visitor' }))
  expect((await find(first.profile.phone)).customer).toEqual(replacement)
  await expect(save(editCustomer(moved, { phone: first.profile.phone }))).rejects.toMatchObject({ statusCode: 409 })
  await expect(save(editCustomer(first, { name: 'Stale' }))).rejects.toMatchObject({ statusCode: 409 })
  expect((await find(moved.profile.phone)).customer).toEqual(moved)
}, 30000)

test('CUS-04,05 · permissions and one-time proof belong to the reviewed phone and revision', async () => {
  const { store, save, find } = await setup()
  const first = await save(customerInput())
  const input = proof(first)
  const verify = () => store.customers.verify(input, owner)
  const [second, retry] = await Promise.all([verify(), verify()])
  expect(second).toEqual(retry)
  expect(second).toMatchObject({ revision: 2, verifiedAt: input.verifiedAt, profile: { campaign: false, contact: false } })
  await expect(store.customers.verify({ ...input, challengeId: randomUUID() }, owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(store.customers.verify({ ...proof(second), challengeId: input.challengeId }, owner)).rejects.toMatchObject({ statusCode: 409 })
  const third = await save(editCustomer(second, { campaign: true }))
  const fourth = await save(editCustomer(third, { contact: true, campaign: false }))
  expect(fourth).toMatchObject({ revision: 4, verifiedAt: input.verifiedAt, profile: { campaign: false, contact: true } })
  const fifth = await save(editCustomer(fourth, { phone: '8898765432', campaign: true }))
  expect(fifth.verifiedAt).toBeUndefined()
  expect(fifth.profile).toMatchObject({ campaign: false, contact: false })
  await expect(store.customers.verify(proof(fourth), owner)).rejects.toMatchObject({ statusCode: 409 })
  expect(await verify()).toEqual(second)
  expect((await find(fifth.profile.phone)).customer).toEqual(fifth)
  const { events } = await store.activity.read({ search: input.operationId })
  expect(events).toMatchObject([{ actor: owner.username, details: 'verify · revision 2' }])
  expect(JSON.stringify(events)).not.toContain(input.challengeId)
}, 30000)

test('CUS-01,02,05 · search and save require consent. Public edits cannot become proof', async () => {
  const { store, save } = await setup()
  const first = await save(customerInput())
  const lookup = { ...customerLookup(first), consent: false as unknown as true }
  await expect(store.customers.lookup(lookup, owner)).rejects.toMatchObject({ statusCode: 400 })
  await expect(save({ ...editCustomer(first, {}), consent: lookup.consent })).rejects.toMatchObject({ statusCode: 400 })
  await expect(save({ ...editCustomer(first, {}), ...proof(first) })).rejects.toMatchObject({ statusCode: 400 })
  const forged = { ...proof(first), code: '123456' }
  await expect(store.customers.verify(forged, owner)).rejects.toMatchObject({ statusCode: 400 })
  expect((await store.customers.lookup(customerLookup(first), owner)).customer).toEqual(first)
}, 30000)
