import { z } from 'zod'
import type { Sale } from '../contracts'
import { profileSchema, type CustomerDraft } from './profile'

export const customerRefSchema = z.strictObject({ id: z.uuid(), revision: z.int32().positive() })
const command = customerRefSchema.extend({ operationId: z.uuid() })
export const customerSchema = command.extend({
  revision: z.int32().nonnegative(), consent: z.literal(true), profile: profileSchema,
})
export const requestCodeSchema = command.extend({ consent: z.literal(true) })
export const confirmCodeSchema = command.extend({ challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/) })
export const proofSchema = command.extend({ challengeId: z.uuid(), verifiedAt: z.iso.datetime() })

export type CustomerRef = z.infer<typeof customerRefSchema>
export type CustomerInput = z.infer<typeof customerSchema>
export type CustomerProof = z.infer<typeof proofSchema>
export type Customer = CustomerRef & {
  companyId: string
  profile: CustomerDraft
  verifiedAt?: string
  actor: string
  at: string
}
export type CustomerOrder = Pick<Sale, 'number' | 'createdAt' | 'service' | 'lines' | 'total'>
export type CustomerView = { customer: Customer | null; orders: CustomerOrder[] }

export class CustomerError extends Error {
  constructor(message: string, readonly statusCode: 400 | 403 | 409 | 422 | 503 = 400) { super(message) }
}

function current(previous: Customer | undefined, ref: CustomerRef, companyId: string) {
  if (previous && (previous.companyId !== companyId || previous.id !== ref.id) ||
    ref.revision !== (previous?.revision ?? 0)) {
    throw new CustomerError('Customer details changed. Find the customer again to review the latest version.', 409)
  }
}

export function nextCustomer(
  previous: Customer | undefined, input: CustomerInput, companyId: string, actor: string, at: string,
): Customer {
  const parsed = customerSchema.safeParse(input)
  if (!parsed.success) throw new CustomerError('Check customer details and permission to save.')
  current(previous, parsed.data, companyId)
  const { id, revision, profile } = parsed.data
  const changed = previous && previous.profile.phone !== profile.phone
  const verifiedAt = !changed && previous?.verifiedAt
  return {
    id, revision: revision + 1, companyId, actor, at,
    profile: changed ? { ...profile, contact: false, campaign: false } : profile,
    ...(verifiedAt && { verifiedAt }),
  }
}

export function verifiedCustomer(previous: Customer, input: CustomerProof, actor: string, at: string): Customer {
  const parsed = proofSchema.safeParse(input)
  if (!parsed.success) throw new CustomerError('Check the phone verification request.')
  current(previous, parsed.data, previous.companyId)
  return { ...previous, revision: previous.revision + 1, actor, at, verifiedAt: parsed.data.verifiedAt }
}
