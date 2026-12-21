import { z } from 'zod'
import { states } from '../siteOptions'

// National input is Indian. Require an explicit country code everywhere else.
export function normalizePhone(value: string): string | undefined {
  if (value.length > 48 || !/^\+?[\d ().-]+$/.test(value.trim())) return
  const number = value.trim().replace(/[ ().-]/g, '')
  const phone = number.startsWith('+') ? number : '+91' + number
  const valid = phone.startsWith('+91') ? /^\+91[6-9]\d{9}$/ : /^\+[1-9]\d{7,14}$/
  if (valid.test(phone)) return phone
}

const phone = z.string().transform((value, ctx) => {
  const result = normalizePhone(value)
  if (result) return result
  ctx.addIssue({ code: 'custom', message: 'Enter a ten-digit Indian mobile or an international number with +.' })
  return z.NEVER
})

const label = (limit: number) => z.string().trim().normalize().max(limit)
  .regex(/^[^\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+$/u, 'Use one line of text.')
  .regex(/[\p{L}\p{N}]/u, 'Enter a name or address.')
const occasion = z.string().regex(/^\d{2}-\d{2}$/).refine(
  value => z.iso.date().safeParse('2000-' + value).success, 'Enter a valid month and day as MM-DD.',
)

const billing = z.strictObject({
  name: label(120), address: label(240),
  state: z.string().refine(code => Object.hasOwn(states, code), 'Choose a billing state or union territory.'),
  pin: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a six-digit PIN code.'),
  gstin: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[A-Z0-9]$/, 'Check the GSTIN.').optional(),
}).refine(value => !value.gstin || value.gstin.startsWith(value.state),
  { path: ['gstin'], message: 'Check the registered billing state against the GSTIN.' })

export const lookupSchema = z.strictObject({ phone, consent: z.literal(true) })
export const profileSchema = z.strictObject({
  name: label(100), phone, email: z.string().trim().max(254).pipe(z.email()).optional(),
  birthday: occasion.optional(), anniversary: occasion.optional(), business: billing.optional(),
  contact: z.boolean(), campaign: z.boolean(),
})
export type CustomerLookup = z.infer<typeof lookupSchema>
export type CustomerDraft = z.infer<typeof profileSchema>
