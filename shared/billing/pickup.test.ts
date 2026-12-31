import { expect, test } from 'vitest'
import { approve, fixture, retail } from '../../tests/billing-domain'
import { advanceEstimate } from './preview'
import { bookingBuyer, validateIdentity } from './pickup'

const buyer = { name: 'Practice guest', state: '27', consent: 'DPDP-1' as const }
const details = { address: 'Practice Lane', pin: '411001' }
const rules = { revision: 1, address: false, pin: false }

test.each([[true, true], [true, false], [false, true], [false, false]])(
  'OB-02D-03 · booking with address %s and PIN %s, estimate and finish without rewriting the reservation',
  (address, pin) => {
    const ctx = fixture()
    const policy = { ...rules, address, pin }
    const identity = validateIdentity({ ...buyer, ...(address && { address: details.address }),
      ...(pin && { pin: details.pin }) }, policy)
    if (address || pin) expect(() => validateIdentity(buyer, policy)).toThrow(/required/)
    ctx.pickup = { rules: policy, identity, request: 'example' }
    const order = { ...retail, channel: 'takeaway' as const, ...bookingBuyer(identity) }
    const booking = approve(ctx, { kind: 'preorder', order, readyAt: '2030-01-10T00:00:00.000Z' })
    booking.pickup = ctx.pickup
    delete ctx.pickup
    const original = structuredClone(booking)
    expect(advanceEstimate(ctx, booking.id)).toBe(12000)
    const issue = () => approve(ctx, { kind: 'fulfil', original: booking.id })
    if (!address || !pin) {
      expect(issue).toThrow(/privately/)
      if (address || pin) {
        ctx.completion = { consent: buyer.consent, ...details }
        expect(issue).toThrow(/Keep the booked/)
      }
      ctx.completion = { consent: buyer.consent, ...(!address && { address: details.address }), ...(!pin && { pin: details.pin }) }
    }
    expect(issue().document?.order.buyer).toMatchObject(details)
    expect(booking).toEqual(original)
  })

test('OB-02D-03 · an optional field still requires valid input, and permission is mandatory', () => {
  for (const bad of [{ pin: '000000' }, { address: '  ' }, { consent: 'old' }, { consent: undefined }]) {
    expect(() => validateIdentity({ ...buyer, ...bad }, rules)).toThrow()
  }
  expect(() => approve(fixture(), { kind: 'preorder', order: retail, readyAt: '2030-01-10T00:00:00.000Z' })).toThrow(/buyer/)
})
