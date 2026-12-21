import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { StaffIdentity } from '../../../shared/staff'
import {
  customerClock, customerInput, customerLookup, customerOwner as owner, editCustomer, setupCustomers,
} from '../../../tests/customerFixture'
import { asOperator, withSessionCheck } from '../../operator'
import { openStore } from '../index'

const forbidden = { statusCode: 403 }
const barista = { username: 'counter', role: 'cashier' } as const

async function open() {
  const store = await openStore(undefined, customerClock)
  onTestFinished(() => store.close())
  return store
}

test('CUS-01 · profiles require an active recorded account and company', async () => {
  const store = await open()
  const input = customerInput()
  const lookup = () => store.customers.lookup({ phone: input.profile.phone, consent: true }, owner)
  await expect(lookup()).rejects.toMatchObject(forbidden)
  await expect(store.customers.save(input, owner)).rejects.toMatchObject(forbidden)
  await store.directory.setup({ operationId: randomUUID(), username: owner.username, password: randomUUID() })
  await expect(lookup()).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining('company') })
  await expect(store.customers.save(input, owner)).rejects.toMatchObject({ statusCode: 400 })
}, 30000)

async function change(store: Awaited<ReturnType<typeof open>>, identity: StaffIdentity, active: boolean) {
  const { revision } = await store.directory.read()
  await store.directory.save({
    operationId: randomUUID(), revision, ...identity, active, ...(revision === 1 && { password: randomUUID() }),
  }, owner.username)
}

async function counter() {
  const store = await open()
  await setupCustomers(store)
  await change(store, barista, true)
  return store
}

test('CUS-09 · counter authority, actor and account status are rechecked before returning private data', async () => {
  const store = await counter()
  const input = customerInput()
  const { lookup, target, save } = store.customers
  const customer = await save(input, barista)
  const ref = { id: customer.id, revision: customer.revision }
  const find = (user: StaffIdentity) => lookup(customerLookup(customer), user)
  expect((await find(owner)).customer).toEqual(customer)
  await expect(save(input, owner)).rejects.toMatchObject({ statusCode: 409 })
  await expect(find({ ...barista, role: 'admin' })).rejects.toMatchObject(forbidden)
  const forged = new Promise((resolve, reject) => asOperator(barista.username, () => { find(owner).then(resolve, reject) }))
  await expect(forged).rejects.toMatchObject(forbidden)
  const chef = { ...barista, role: 'chef' } as const
  await change(store, chef, true)
  await expect(find(chef)).rejects.toMatchObject(forbidden)
  await expect(target(ref, barista)).rejects.toMatchObject(forbidden)
  await expect(save(input, barista)).rejects.toMatchObject(forbidden)
  const cafe = { ...barista, role: 'cafe' } as const
  await change(store, cafe, true)
  expect(await target(ref, cafe)).toEqual(customer)
  await change(store, cafe, false)
  await expect(find(cafe)).rejects.toMatchObject(forbidden)
  await expect(save(editCustomer(customer, { contact: true }), cafe)).rejects.toMatchObject(forbidden)
}, 30000)

function switchDuring(work: () => Promise<unknown>) {
  let checks = 0
  return new Promise((resolve, reject) => {
    withSessionCheck(() => ++checks === 1, () => { work().then(resolve, reject) })
  })
}

test('CUS-09 · a session change during a read, commit or retry prevents disclosure and rolls back writes', async () => {
  const store = await open()
  await setupCustomers(store)
  const input = customerInput()
  const save = () => store.customers.save(input, owner)
  const find = () => store.customers.lookup({ consent: true, phone: input.profile.phone }, owner)
  await expect(switchDuring(save)).rejects.toMatchObject(forbidden)
  expect(await find()).toEqual({ customer: null, orders: [] })
  expect((await store.activity.read({ search: input.operationId })).events).toEqual([])
  const first = await save()
  await expect(switchDuring(find)).rejects.toMatchObject(forbidden)
  await expect(switchDuring(save)).rejects.toMatchObject(forbidden)
  expect((await find()).customer).toEqual(first)
  expect((await store.activity.read({ search: input.operationId })).events).toHaveLength(1)
}, 30000)
