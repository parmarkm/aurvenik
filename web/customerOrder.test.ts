import { expect, test } from 'vitest'
import type { Checkout } from '../shared/contracts'
import { holdInputSchema } from '../shared/holds'
import { cashPayload } from './customerOrder'
import { restoreCash } from './useCheckoutSubmission'

const order: Checkout = {
  operationId: '6d16dfc8-f344-46b3-b6dd-48200accd87a',
  service: 'Takeaway', items: [{ productId: 'coffee', quantity: 1 }], menuRevision: 12,
}
const claimId = 'c405fa0d-22ba-49b3-9b08-61494cc26593'
const customer = { id: 'f6b555fa-cb9a-4949-adec-657b09df4c09', revision: 2 }
const selected = { ...customer, display: 'A… · •••• 3210' }

test('only the cash command carries a reviewed reference, never the masked display', () => {
  const payload = cashPayload({ ...order, claimId }, selected)
  expect(payload).toStrictEqual({ ...order, claimId, customer, linkConsent: 'DPDP-1' })
  expect(restoreCash(JSON.stringify(payload)).draft).toStrictEqual(order)
  expect(cashPayload(payload)).toStrictEqual({ ...order, claimId })
  expect(cashPayload(payload, selected)).toStrictEqual(payload)
  expect(cashPayload({ ...order, customer })).toStrictEqual(order)
  expect(order).not.toHaveProperty('customer')
})

test('a linked retry preserves its claim and revision while the editable draft remains holdable', () => {
  const saved = { ...order, claimId, customer }
  const { checkout, draft } = restoreCash(JSON.stringify(saved))
  expect(checkout).toStrictEqual(saved)
  expect(draft).toStrictEqual(order)
  expect(holdInputSchema.safeParse({ ...draft, label: 'Table 3' }).success).toBe(true)
  expect(restoreCash(JSON.stringify(order))).toStrictEqual({ checkout: order, draft: order })
  expect(() => restoreCash(JSON.stringify({ ...saved, customer: selected }))).toThrow()
})
