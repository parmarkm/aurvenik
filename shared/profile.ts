import { z } from 'zod'
import type { Company } from './company'
import { licences } from './profile/licences'
import { banks } from './profile/banks'
import { contacts } from './profile/contacts'
import { directors } from './profile/directors'
import { documents } from './profile/documents'
import { details } from './profile/details'

const sections = { details, contacts, directors, licences, banks, documents }

export function singleRecord(section: ProfileSection) {
  return section === 'details' || section === 'contacts'
}
export type ProfileSection = keyof typeof sections
export type Fields = Record<string, string>
export type ProfileRecord = {
  recordId: string
  section: ProfileSection
  values: Fields
  revision: number
  at: string
}
export type ProfileSnapshot = { company: Company | null; revision: number; records: ProfileRecord[] }

const command = z.strictObject({
  id: z.uuid(), companyId: z.uuid(), revision: z.int().nonnegative(), recordId: z.uuid(),
  section: z.enum(Object.keys(sections) as ProfileSection[]),
  values: z.record(z.string().regex(/^[a-zA-Z][a-zA-Z0-9]*$/), z.string().trim()),
})
export type ProfileInput = z.infer<typeof command>

// Both entry points validate the identical approved replacement, including cleared fields.
export const profileInputSchema = command.transform((input, ctx): ProfileInput => {
  const result = sections[input.section].safeParse(input.values)
  if (!result.success) {
    const first = result.error.issues[0]
    const message = first.code === 'invalid_type' ? 'Complete the required fields.' : first.message
    ctx.addIssue({ code: 'custom', message, path: ['values', ...first.path] })
    return z.NEVER
  }
  return { ...input, values: result.data as Fields }
})
