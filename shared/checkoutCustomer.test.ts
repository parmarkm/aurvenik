import { randomUUID } from 'node:crypto'
import { expect, test } from 'vitest'
import { cartClaimSchema } from './carts'
import { cashCheckoutSchema, checkoutSchema } from './contracts'
import { customerRefSchema } from './customers'
import { holdInputSchema } from './holds'

const order = {
  operationId: randomUUID(), service: 'Dine in', menuRevision: 0, items: [{ productId: 'coffee', quantity: 1 }],
}
const customer = { id: randomUUID(), revision: 1 }

test('only final cash confirmation accepts an optional reviewed customer', () => {
  expect(cashCheckoutSchema.parse(order)).toEqual(order)
  const linked = { ...order, customer }
  expect(cashCheckoutSchema.parse(linked)).toEqual(linked)
  expect(checkoutSchema.safeParse(linked).success).toBe(false)
  const hold = { ...order, label: 'Table 1' }
  const claim = { ...order, claimId: randomUUID(), cartCommand: randomUUID() }
  expect(holdInputSchema.parse(hold)).toEqual(hold)
  expect(cartClaimSchema.parse(claim)).toEqual(claim)
  expect(holdInputSchema.safeParse({ ...hold, customer }).success).toBe(false)
  expect(cartClaimSchema.safeParse({ ...claim, customer }).success).toBe(false)
})

test('customer and checkout agree on the opaque reference and reject personal details', () => {
  expect(customerRefSchema.parse(customer)).toEqual(customer)
  const invalid = [
    null, customer.id, { ...customer, id: 'unknown' }, { id: customer.id }, { ...customer, revision: 0 },
    { ...customer, revision: 1.5 }, { ...customer, revision: 2 ** 31 }, { ...customer, phone: '+919876543210' },
  ]
  for (const value of invalid) {
    expect(customerRefSchema.safeParse(value).success).toBe(false)
    expect(cashCheckoutSchema.safeParse({ ...order, customer: value }).success).toBe(false)
  }
  expect(cashCheckoutSchema.safeParse({ ...order, customer, name: 'Visitor' }).success).toBe(false)
})
