import { expect, test } from 'vitest'
import type { BillingView } from '../../shared/billing'
import { proposal } from './proposal'

const companyId = '85afb6c7-5e48-4fe1-8800-cba48b7e0fe5'
const siteId = '5a3e1d10-6cd3-4a41-b47a-1cc86729f4de'
const view: BillingView = {
  companyId, revision: 2, today: '2026-12-21', sites: [], menu: { revision: 1, products: [] }, rows: [], unbilled: [],
}
const cafe = { productId: 'coffee', quantity: '1', activity: 'cafe', supply: 'restaurant', basis: 'inclusive',
  discount: '1.15', place: 'performance', placeState: '27' }
const retail = { productId: 'bread', quantity: '3', activity: 'retail', supply: 'goods', basis: 'exclusive',
  discount: '0', place: 'handover', placeState: '27' }

function sale() {
  const form = new FormData()
  for (const fields of [{ siteId, market: 'retail', channel: 'takeaway', settlement: 'cash' }, cafe, retail]) {
    for (const [name, value] of Object.entries(fields)) form.append(name, value)
  }
  return form
}

test('SAL-02/03 · a mixed order keeps separate place, activity and paise per line', () => {
  const draft = proposal(view, 'issue', sale())
  expect(draft).toMatchObject({ companyId, revision: 2, change: { kind: 'issue', order: { lines: [
    { productId: 'coffee', quantity: 1, activity: 'cafe', place: 'performance', discount: 115, inclusive: true },
    { productId: 'bread', quantity: 3, activity: 'retail', place: 'handover', discount: 0, inclusive: false },
  ] } } })
  expect(draft.id).not.toEqual(proposal(view, 'issue', sale()).id)
  const form = sale()
  form.set('discount', '1.155')
  expect(() => proposal(view, 'issue', form)).toThrow(/two decimal places/)
})

test('SAL-02/07 · buyer details stay off anonymous requests, booking time stays in India', () => {
  const form = sale()
  const buyer = { buyerName: 'Example Foods', address: 'Market Lane', state: '27', pin: '400001' }
  for (const [name, value] of Object.entries(buyer)) form.set(name, value)
  form.set('contact', 'true')
  expect(proposal(view, 'issue', form).change).not.toHaveProperty('order.buyer')
  form.set('buyer', 'business')
  form.set('readyAt', '2026-12-22T16:00')
  expect(() => proposal(view, 'preorder', form)).toThrow(/consent/)
  form.set('consent', 'DPDP-1')
  const draft = proposal(view, 'preorder', form)
  expect(draft.change).toMatchObject({ kind: 'preorder', readyAt: '2026-12-22T10:30:00.000Z' })
  expect(draft.change).toHaveProperty('order.buyer', { name: 'Example Foods', address: 'Market Lane', state: '27', pin: '400001' })
  expect(draft.change).not.toHaveProperty('order.contact')
})
