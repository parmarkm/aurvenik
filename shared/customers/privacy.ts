import { z } from 'zod'
import { lookupSchema } from './profile'
import { customerRefSchema, customerSchema, requestCodeSchema } from './state'

export const privacyNotice = { notice: 'DPDP-1', adult: true } as const
const acknowledgement = { notice: z.literal(privacyNotice.notice), adult: z.literal(true) }

// Validate attestation on the wire. Never attach it to profile fields or treat
// it as permission to send messages, disclose paid history or link a sale.
export const privateLookup = lookupSchema.extend(acknowledgement)
export const privateSave = customerSchema.extend(acknowledgement)
export const privateSend = requestCodeSchema.extend(acknowledgement)
export const privateReview = customerRefSchema.extend({ ...acknowledgement, consent: z.literal(true) })

export const customerErasureSchema = customerRefSchema.extend({
  operationId: z.uuid(), identityChecked: z.literal(true), retentionChecked: z.literal(true), confirmed: z.literal(true),
})
export type CustomerErasure = z.infer<typeof customerErasureSchema>

export const privatePermissions = privateReview.extend({
  operationId: z.uuid(), contact: z.boolean(), campaign: z.boolean(),
})
export type CustomerPermissions = z.infer<typeof privatePermissions>
