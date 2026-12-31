import { z } from 'zod'
import { customerSchema, privacyNotice } from '../customers'
import { check } from './schema'
import type { BillEntry } from './types'

const business = customerSchema.shape.profile.shape.business.unwrap()
const fields = business.shape
const consent = z.literal(privacyNotice.notice)
export const pickupIdentity = z.strictObject({
  name: fields.name, state: fields.state, address: fields.address.optional(), pin: fields.pin.optional(), consent,
})
export const completion = z.strictObject({
  address: fields.address.optional(), pin: fields.pin.optional(), consent,
})
export type Completion = z.infer<typeof completion>
export type BookingIdentity = z.infer<typeof pickupIdentity>
export type FieldRules = { revision: number; address: boolean; pin: boolean }
export type PickupEvidence = {
  rules: FieldRules
  identity?: BookingIdentity
  request: string
}

export function validateIdentity(input: unknown, rules: FieldRules) {
  const result = pickupIdentity.safeParse(input)
  check(result.success, 'Review the buyer details and confirm permission.')
  check(!rules.address || result.data.address, 'Enter the required billing address.')
  check(!rules.pin || result.data.pin, 'Enter the required postal PIN.')
  return result.data
}

// Keep a partial identity out of the complete billing profile and its tax classification.
export function bookingBuyer(identity: BookingIdentity) {
  const { consent, ...buyer } = identity
  return buyer.address && buyer.pin ? { buyer: business.parse(buyer), consent } : {}
}

export function invoiceOrder(row: BillEntry, input?: Completion) {
  check(row.change.kind === 'preorder', 'Select a booking.')
  const { order } = row.change
  const initial = row.pickup?.identity
  if (!initial || order.buyer) {
    check(!input, 'Keep the original buyer details.')
    return order
  }
  const result = completion.safeParse(input)
  check(result.success, 'Complete missing buyer details privately before billing.')
  const { address, pin } = result.data
  check(!initial.address || !address, 'Keep the booked address.')
  check(!initial.pin || !pin, 'Keep the booked postal PIN.')
  const identity = { ...initial, address: initial.address ?? address, pin: initial.pin ?? pin }
  const full = bookingBuyer(identity)
  check(full.buyer, 'A named invoice requires a complete address and postal PIN.')
  return { ...order, ...full }
}
