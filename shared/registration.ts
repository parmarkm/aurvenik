import { z } from 'zod'

const day = z.iso.date().refine(value => !value.startsWith('0000-'), 'Enter a valid date.')
// A format check cannot establish issuance or registration validity.
const gstin = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/

export const registrationInputSchema = z.strictObject({
  id: z.uuid(),
  siteId: z.uuid(),
  status: z.enum(['registered', 'unregistered']),
  gstin: z.string().trim().regex(/^[A-Za-z0-9]*$/, 'Use letters and numbers for the GSTIN.').toUpperCase(),
  from: day,
  through: day,
}).refine(row => row.from <= row.through, {
  path: ['through'], message: 'End date must be on or after the start date.',
}).refine(row => row.status === 'registered' ? gstin.test(row.gstin) : row.gstin === '', {
  path: ['gstin'], message: 'Enter a valid GSTIN for a registered site. Leave it empty for an unregistered site.',
})

export type RegistrationInput = z.infer<typeof registrationInputSchema>
export type Registration = RegistrationInput & { createdAt: string; actor: string }

export function registrationMatchesState(input: RegistrationInput, stateCode: string) {
  return input.status === 'unregistered' || input.gstin.startsWith(stateCode)
}

export function registrationOverlaps(rows: Registration[], input: RegistrationInput) {
  return rows.some(row => row.siteId === input.siteId && row.from <= input.through && input.from <= row.through)
}

export function registrationOn(rows: Registration[], siteId: string, date: string): Registration | undefined {
  if (!day.safeParse(date).success) return undefined
  return rows.find(row => row.siteId === siteId && row.from <= date && date <= row.through)
}
