import { payReviewed } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import { privacyNotice } from '../../../shared/customers'
import { billingClock, billingOwner, setupBilling, walkIn } from '../../../tests/billingFixture'
import { customerInput } from '../../../tests/customerFixture'
import { openStore } from '../index'

const cash = { service: 'Dine in' as const, items: [{ productId: 'coffee', quantity: 1 }] }
const actor = billingOwner.username

async function practice() {
  let now = billingClock()
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  await store.directory.setup({ operationId: randomUUID(), password: randomUUID(), username: actor })
  const setup = await setupBilling(store)
  const profile = customerInput({
    email: 'visitor@example.invalid', contact: true, campaign: true,
    business: { name: 'Private company', address: 'Private address', state: '29', pin: '560001', gstin: '29ABCDE1234F1Z5' },
  })
  const { id, revision } = await store.customers.save(profile, billingOwner, privacyNotice.notice)
  const customer = { id, revision }
  const { number, createdAt, total } = await payReviewed(store, {
    ...cash, operationId: randomUUID(), customer, linkConsent: privacyNotice.notice,
  }, actor)
  const midnight = () => { now = new Date('2026-12-21T18:30:00Z') }
  return { store, customer, midnight, expected: { number, createdAt, total }, ...setup }
}

function privateFieldsAbsent(value: unknown, id: string) {
  expect(JSON.stringify(value)).not.toContain(id)
  expect(JSON.stringify(value)).not.toMatch(/visitor|9876543210|private company|private address|29ABCDE1234F1Z5|campaign/i)
}

test('SAL-04 · a linked POS receipt is billable without exposing the profile or billing it twice', async () => {
  const { store, expected, read, save, owner, cafe, customer } = await practice()
  const view = await read(expected.number)
  expect(view.unbilled).toEqual([expected])
  privateFieldsAbsent(view, customer.id)
  const order = { ...walkIn(cafe.id), receipt: expected.number }
  const source = await save({ kind: 'issue', order })
  expect(source.document?.order.buyer).toBeUndefined()
  privateFieldsAbsent(source, customer.id)
  await save({ kind: 'issue', order: walkIn(cafe.id) })
  expect((await read()).unbilled).toEqual([])
  await expect(read(expected.number)).rejects.toMatchObject({ statusCode: 409 })
  await store.customers.erase!({
    operationId: randomUUID(), ...customer, identityChecked: true, retentionChecked: true, confirmed: true,
  }, owner)
  expect(await store.billing.document(source.id, owner)).toEqual(source.document)
  expect((await read()).unbilled).toEqual([])
  expect(await store.today()).toMatchObject({ count: 2, total: 24000 })
})

test('SAL-04 · IST midnight excludes yesterday and invalidates outstanding approvals', async () => {
  const { store, expected, read, proposal, owner, cafe, midnight } = await practice()
  const order = { ...walkIn(cafe.id), receipt: expected.number }
  const input = await proposal({ kind: 'issue', order })
  midnight()
  const { number, total, createdAt } = await payReviewed(store, { ...cash, operationId: randomUUID() }, actor)
  await expect(store.billing.save(input, owner)).rejects.toThrow(/today/)
  expect((await read()).unbilled).toEqual([{ number, total, createdAt }])
})
