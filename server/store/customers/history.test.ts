import { payReviewed, stockCoffee } from '../../../tests/cleared-sale'
import { randomUUID } from 'node:crypto'
import { expect, onTestFinished, test } from 'vitest'
import type { Sale } from '../../../shared/contracts'
import type { Customer } from '../../../shared/customers'
import { customerClock, customerInput, customerLookup, customerOwner, editCustomer, setupCustomers } from '../../../tests/customerFixture'
import { openStore } from '../index'

function order({ number, service, lines, createdAt, total }: Sale) {
  return { number, service, lines, createdAt, total }
}

test('CUS-08 · return only linked order details newest first, across profile versions and trading days', async () => {
  let now = customerClock()
  const store = await openStore(undefined, () => now)
  onTestFinished(() => store.close())
  await setupCustomers(store)
  const { save, lookup } = store.customers
  const history = async (customer: Customer) => (await lookup(customerLookup(customer), customerOwner)).orders
  await stockCoffee(store, 10)
  const buy = (quantity: number, customer?: Customer) => payReviewed(store, {
    operationId: randomUUID(), items: [{ productId: 'coffee', quantity }], service: 'Takeaway',
    ...(customer && { linkConsent: 'DPDP-1' as const, customer: { id: customer.id, revision: customer.revision } }),
  }, customerOwner.username)
  const first = await save(customerInput(), customerOwner)
  const second = await save(customerInput({ phone: '9001234567' }), customerOwner)
  const one = await buy(1, first)
  const two = await buy(2, second)
  await buy(3)
  now = new Date('2026-12-22T11:00:00Z')
  const edited = await save(editCustomer(first, { contact: true }), customerOwner)
  const four = await buy(4, edited)
  expect(await history(edited)).toEqual([order(four), order(one)])
  expect(await history(second)).toEqual([order(two)])
}, 30000)
