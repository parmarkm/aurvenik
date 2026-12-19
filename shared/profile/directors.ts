import { z } from 'zod'
import { directoryUsername } from '../directory'
import { line } from './details'
import { email, phone } from './contacts'

export const directors = z.strictObject({
  name: line(160).min(1, 'Enter a full name.'),
  din: z.string().regex(/^\d{8}$/, 'Enter an eight-digit DIN.'),
  designation: line(80).min(1, 'Enter a designation.'),
  from: z.iso.date('Enter the appointment date.'),
  resigned: z.iso.date('Check the resignation date.').optional(),
  phone: phone.optional(), email: email.optional(),
  staff: directoryUsername.optional(),
  signatory: z.enum(['yes', 'no'], { error: 'Choose whether this director can sign.' }),
  scope: line(240).optional(),
}).superRefine((values, ctx) => {
  if (values.resigned && values.resigned <= values.from) {
    ctx.addIssue({ code: 'custom', message: 'Resignation must follow appointment.' })
  }
  if ((values.signatory === 'yes') !== !!values.scope) {
    ctx.addIssue({ code: 'custom', message: 'Enter authority only for an authorised signatory.' })
  }
})

export function termStatus(values: Record<string, string>, day: string) {
  if (day < values.from) return 'Upcoming'
  if (values.resigned && day >= values.resigned) return 'Former'
  return 'Current'
}
