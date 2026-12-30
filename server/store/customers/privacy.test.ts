import { payReviewed, reviewed, stockCoffee } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { CustomerErasure, CustomerRef } from '../../../shared/customers'
import {
  customerClock, customerInput, customerLookup, customerOwner as owner, editCustomer, setupCustomers,
} from '../../../tests/customerFixture'
import { withSessionCheck } from '../../operator'
import { openStore } from '../index'

const barista = { username: 'barista', role: 'cashier' } as const
const forbidden = { statusCode: 403 }, conflict = { statusCode: 409 }
const ref = ({ id, revision }: CustomerRef) => ({ id, revision })

function approval(profile: CustomerRef): CustomerErasure {
  return { ...ref(profile), operationId: randomUUID(), confirmed: true, identityChecked: true, retentionChecked: true }
}

async function setup() {
  const store = await openStore(undefined, customerClock)
  onTestFinished(() => store.close())
  await setupCustomers(store)
  await store.directory.save({
    ...barista, revision: 1, active: true, operationId: randomUUID(), password: randomUUID(),
  }, owner.username)
  return store
}

function changeSession(work: () => Promise<unknown>) {
  let calls = 0
  return new Promise((resolve, reject) => {
    withSessionCheck(() => ++calls === 1, () => { work().then(resolve, reject) })
  })
}

test('DP-01,02 · evidence is bound to the approval, access log has no match or customer data', async () => {
  const { customers, activity } = await setup()
  const input = customerInput()
  const customer = await customers.save(input, barista, 'DPDP-1')
  await expect(customers.save(input, barista)).rejects.toMatchObject(conflict)
  await expect(customers.save(input, barista, 'wrong' as 'DPDP-1')).rejects.toMatchObject({ statusCode: 400 })
  expect(await customers.save(input, barista, 'DPDP-1')).toEqual(customer)
  expect(await customers.find!(customerLookup(customer), barista)).toEqual(customer)
  expect(await customers.history!(ref(customer), barista)).toEqual([])
  const entries = async () => (await activity.read({ search: 'Customer access' })).events
  expect(await entries()).toEqual([])
  await expect(customers.auditAccess!('history', owner)).rejects.toMatchObject(forbidden)
  await expect(customers.auditAccess!('history', { ...barista, role: 'admin' }, ref(customer))).rejects.toMatchObject(forbidden)
  await expect(customers.auditAccess!(customer.profile.name as 'lookup', barista)).rejects.toMatchObject(forbidden)
  await expect(changeSession(() => customers.auditAccess!('history', owner, ref(customer)))).rejects.toMatchObject(forbidden)
  for (const purpose of ['lookup', 'details', 'history'] as const) await customers.auditAccess!(purpose, barista, ref(customer))
  const records = await entries()
  expect(records).toMatchObject(['history', 'details', 'lookup'].map(purpose => ({
    actor: barista.username, action: 'Customer access', details: purpose + ' · DPDP-1', links: [],
  })))
  for (const value of [customer.id, input.operationId, customer.profile.phone, customer.profile.name]) {
    expect(JSON.stringify(records)).not.toContain(value)
  }
}, 30000)

async function rejectStale(customers: Awaited<ReturnType<typeof setup>>['customers'], first: CustomerRef) {
  await expect(customers.history!(ref(first), owner)).rejects.toMatchObject(conflict)
  await expect(customers.auditAccess!('details', owner, ref(first))).rejects.toMatchObject(conflict)
  await expect(customers.erase!(approval(first), owner)).rejects.toMatchObject(conflict)
}

test('DP-03 · erasure rechecks the Owner, current revision, identity and retention approval', async () => {
  const { customers, activity } = await setup()
  const first = await customers.save(customerInput(), barista)
  const input = editCustomer(first, { name: 'Corrected Guest' })
  const current = await customers.save(input, barista, 'DPDP-1')
  const request = approval(current)
  const erase = () => customers.erase!(request, owner)
  await rejectStale(customers, first)
  await expect(customers.erase!(request, barista)).rejects.toMatchObject(forbidden)
  await expect(customers.erase!(request, { ...barista, role: 'admin' })).rejects.toMatchObject(forbidden)
  await expect(customers.erase!({ ...request, operationId: input.operationId }, owner)).rejects.toMatchObject(conflict)
  for (const key of ['confirmed', 'identityChecked', 'retentionChecked']) {
    await expect(customers.erase!({ ...request, [key]: false }, owner)).rejects.toMatchObject({ statusCode: 400 })
  }
  await expect(changeSession(erase)).rejects.toMatchObject(forbidden)
  expect(await customers.find!(customerLookup(current), owner)).toEqual(current)
  expect((await activity.read({ search: request.operationId })).events).toHaveLength(0)
  expect(await Promise.all([erase(), erase()])).toEqual([{ erased: true }, { erased: true }])
  await expect(customers.erase!(request, barista)).rejects.toMatchObject(forbidden)
  await expect(customers.erase!({ ...request, id: randomUUID() }, owner)).rejects.toMatchObject(conflict)
  await expect(customers.erase!({ ...request, revision: 1 }, owner)).rejects.toMatchObject(conflict)
  await expect(customers.save({ ...customerInput(), operationId: request.operationId }, owner)).rejects.toMatchObject(conflict)
  expect((await activity.read({ search: request.operationId })).events).toMatchObject([{ action: 'Customer erasure' }])
}, 30000)

test('DP-03 · a paid receipt and exact retry survive erasure, further links and ID reuse fail', async () => {
  const store = await setup()
  await stockCoffee(store, 2)
  const { customers, checkout, today } = store
  const first = await customers.save(customerInput(), owner, 'DPDP-1')
  const order = {
    service: 'Takeaway' as const, operationId: randomUUID(), customer: ref(first), linkConsent: 'DPDP-1' as const,
    items: [{ productId: 'coffee', quantity: 1 }],
  }
  Object.assign(order, await reviewed(store, order, owner.username))
  const paid = await checkout(order, owner.username)
  expect(await customers.history!(ref(first), owner)).toMatchObject([{ number: paid.number }])
  await customers.erase!(approval(first), owner)
  await expect(customers.auditAccess!('history', owner, ref(first))).rejects.toMatchObject(conflict)
  expect(await checkout(order, owner.username)).toEqual(paid)
  await expect(payReviewed(store, { ...order, operationId: randomUUID() }, owner.username)).rejects.toMatchObject({ statusCode: 422 })
  expect((await today()).count).toBe(1)
  await expect(customers.target(ref(first), owner)).rejects.toMatchObject(conflict)
  await expect(customers.history!(ref(first), owner)).rejects.toMatchObject(conflict)
  await expect(customers.save(editCustomer(first, {}), owner)).rejects.toMatchObject(conflict)
  await expect(customers.save({ ...customerInput(), id: first.id }, owner)).rejects.toMatchObject(conflict)
  expect(await customers.lookup(customerLookup(first), owner)).toEqual({ customer: null, orders: [] })
  const fresh = await customers.save(customerInput(), owner, 'DPDP-1')
  expect(fresh.id).not.toBe(first.id)
  expect(await customers.history!(ref(fresh), owner)).toEqual([])
}, 30000)

test('DP-02 · withdraw just marketing without resubmitting optional details or changing phone proof', async () => {
  const { customers, activity } = await setup()
  const input = customerInput({ birthday: '04-13', email: 'private@example.test', contact: true, campaign: true })
  const first = await customers.save(input, owner, 'DPDP-1')
  const verifiedAt = customerClock().toISOString()
  const verified = await customers.verify({
    ...ref(first), operationId: randomUUID(), challengeId: randomUUID(), verifiedAt,
  }, owner)
  const change = {
    ...ref(verified), operationId: randomUUID(), consent: true, notice: 'DPDP-1', adult: true, contact: true, campaign: false,
  } as const
  const forged = { ...change, profile: input.profile }
  await expect(customers.permissions!(forged, barista)).rejects.toMatchObject({ statusCode: 400 })
  const submit = () => customers.permissions!(change, barista)
  const [saved, retry] = await Promise.all([submit(), submit()])
  expect(retry).toEqual(saved)
  expect(saved).toMatchObject({ revision: 3, verifiedAt, profile: { ...input.profile, campaign: false } })
  await expect(customers.permissions!({ ...change, contact: false }, barista)).rejects.toMatchObject(conflict)
  await expect(customers.permissions!({ ...change, operationId: randomUUID() }, barista)).rejects.toMatchObject(conflict)
  await expect(customers.permissions!(change, owner)).rejects.toMatchObject(conflict)
  expect((await activity.read({ search: change.operationId })).events).toMatchObject([{ details: 'permissions · revision 3' }])
}, 30000)
